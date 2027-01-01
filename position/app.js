import { analyser, conseil, mediane, pli } from './calc.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const html = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nb = (v, u = '') => Number.isFinite(v) ? Math.round(v) + u : '–';
const mmTxt = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' mm';
const reg = JSON.parse(localStorage.getItem('position.reglages') || '{}');
reg.velo ??= 'Graxx'; reg.cam ??= 'environment'; reg.mm ??= {};
const garder = () => localStorage.setItem('position.reglages', JSON.stringify(reg));

/* ---------- mémoire du téléphone ---------- */
const base = new Promise((ok, non) => {
  const r = indexedDB.open('position', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('essais', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error);
});
const bd = async (mode, f) => { const d = await base; return new Promise((ok, non) => { const q = f(d.transaction('essais', mode).objectStore('essais')); q.onsuccess = () => ok(q.result); q.onerror = () => non(q.error); }); };
const tous = async () => (await bd('readonly', s => s.getAll())).sort((a, b) => b.id - a.id);
const ecrire = e => bd('readwrite', s => s.put(e));

/* ---------- écrans ---------- */
let ecran = 'accueil';
function va(nom, hist = true) {
  if (ecran === 'mesure' && nom !== 'mesure') arreter();
  ecran = nom; $$('main').forEach(m => m.hidden = m.id !== nom); scrollTo(0, 0);
  if (hist) nom === 'accueil' ? history.replaceState({ e: nom }, '') : history.pushState({ e: nom }, '');
  if (nom === 'accueil') accueil();
}
addEventListener('popstate', () => va('accueil', false));
$$('[data-va]').forEach(b => b.onclick = () => va(b.dataset.va));
$('#aideBtn').onclick = () => $('#aide').showModal();

function regle(points, petit) { // l'échelle du pli du genou : l'élément qui revient partout
  const X = v => 6 + (Math.max(15, Math.min(50, v)) - 15) / 35 * 340, h = petit ? 14 : 66, y = petit ? 7 : 26;
  const r = (a, b, c) => `<rect x="${X(a)}" y="${y - (petit ? 4 : 9)}" width="${X(b) - X(a)}" height="${petit ? 8 : 18}" fill="${c}"/>`;
  return `<svg class="regle" viewBox="0 0 360 ${h}" role="img" aria-label="Échelle du pli du genou">
  <line x1="6" x2="354" y1="${y}" y2="${y}" stroke="#a9a49a" stroke-width="2"/>${r(30, 40, '#cfe3d4')}${r(35, 38, '#2e7a4d')}
  ${petit ? '' : [20, 30, 40, 50].map(v => `<text x="${X(v)}" y="50" text-anchor="middle">${v}°</text>`).join('') + '<text x="6" y="65">selle trop haute</text><text x="354" y="65" text-anchor="end">selle trop basse</text>'}
  ${points.map((v, i) => `<circle cx="${X(v)}" cy="${y}" r="${i ? 5 : petit ? 6 : 10}" fill="${i ? '#fff' : '#121418'}" stroke="${i ? '#5d626a' : '#fff'}" stroke-width="2"/>`).reverse().join('')}</svg>`;
}
const avis = e => e.fiable ? conseil(e.bas) : { etat: 'limite', titre: 'Mesure peu sûre', action: e.source === 'caméra' && e.ips < 15 ? 'Le téléphone suit trop lentement en direct. Filme 30 secondes avec l\'appareil photo, puis touche « Analyser une vidéo ».' : 'La jambe a été mal vue par moments. Refais un essai avec plus de lumière avant de toucher à la selle.' };
const quand = id => new Date(id).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
// Deux essais se comparent sur la lecture automatique, même si l'un a été corrigé à la main.
function compare(e, p) {
  if (!p) return '';
  if (e.cote !== p.cote) return 'Autre jambe que l\'essai d\'avant : pas de comparaison.';
  const d = e.auto - p.auto, dm = e.mm - p.mm, a = e.cadre, b = p.cadre;
  // Cadrage différent : la lecture peut changer de 5° sans que la position ait bougé (vérifié sur les vidéos du 30/12).
  if (a && b && (Math.abs(a.l / b.l - 1) > .06 || Math.hypot(a.x - b.x, a.y - b.y) > .05 || Math.abs(a.r - b.r) > .05)) return 'Le téléphone a bougé depuis l\'essai d\'avant : ces deux essais ne se comparent pas bien.';
  const q = Math.abs(d) < 2 ? 'pli presque identique' : `genou ${Math.abs(d).toFixed(0)}° ${d > 0 ? 'plus' : 'moins'} plié`;
  return `Par rapport à l'essai d'avant (${dm ? 'selle ' + mmTxt(dm) : 'même hauteur'}) : ${q}.`;
}
async function accueil() {
  $$('[data-velo]').forEach(b => b.classList.toggle('on', b.dataset.velo === reg.velo));
  const l = (await tous()).filter(e => e.velo === reg.velo), d = l[0];
  if (d) {
    const c = avis(d);
    $('#bilan').innerHTML = `<p class="verdict ${c.etat}">${c.titre}</p><p>${c.action}</p>${regle(l.slice(0, 6).map(e => e.bas))}<p class="doux">Point noir : dernier essai. Points blancs : les essais d'avant.</p>`;
  } else $('#bilan').innerHTML = `<p class="verdict">Pas encore d'essai</p><p>Fais-en un avec la selle comme elle est, puis un autre après l'avoir bougée.</p>${regle([])}`;
  $('#titreEssais').hidden = !d;
  const z = $('#liste'); z.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src)); z.innerHTML = '';
  for (const e of l) {
    const b = document.createElement('button'); b.className = 'essai';
    b.innerHTML = `<img alt="">` + `<span>Selle ${mmTxt(e.mm)}<br><small>${quand(e.id)}, jambe ${e.cote}${e.genou != null ? `, genou ${e.genou}/10` : ''}</small></span><strong>${nb(e.bas, '°')}</strong>${regle([e.bas], true)}`;
    b.querySelector('img').src = URL.createObjectURL(e.image); b.onclick = () => resultat(e); z.append(b);
  }
}
$$('[data-velo]').forEach(b => b.onclick = () => { reg.velo = b.dataset.velo; garder(); accueil(); });

/* ---------- préparation ---------- */
const majPrep = () => { $('#mm').textContent = mmTxt(reg.mm[reg.velo] || 0); $$('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === reg.cam)); };
$('#filmer').onclick = () => { majPrep(); va('prep'); charger().catch(() => {}); };
$$('[data-pas]').forEach(b => b.onclick = e => { e.preventDefault(); reg.mm[reg.velo] = (reg.mm[reg.velo] || 0) + +b.dataset.pas; garder(); majPrep(); });
$$('[data-cam]').forEach(b => b.onclick = () => { reg.cam = b.dataset.cam; garder(); majPrep(); });
$('#demarrer').onclick = () => lancer(null);
$('#fichier').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) lancer(f); };

/* ---------- voix ---------- */
let muet = false, dit = 0;
function dire(t, fort) {
  $('#consigne').textContent = t;
  if (muet || !window.speechSynthesis) return;
  if (!fort && performance.now() - dit < 6000) return;
  dit = performance.now(); speechSynthesis.cancel();
  const m = new SpeechSynthesisUtterance(t.replace('°', ' degrés')); m.lang = 'fr-FR'; speechSynthesis.speak(m);
}

/* ---------- repérage du corps ---------- */
let ia;
function charger() {
  return ia ??= (async () => {
    const { PoseLandmarker, FilesetResolver } = await import('./ia/vision_bundle.mjs');
    const f = await FilesetResolver.forVisionTasks(new URL('ia', location.href).href);
    // Image par image : le mode « vidéo » lisse les points et les fait traîner derrière la pédale.
    const o = d => ({ baseOptions: { modelAssetPath: 'ia/pose.task', delegate: d }, runningMode: 'IMAGE', numPoses: 1 });
    if (/calcul=cpu/.test(location.search)) return PoseLandmarker.createFromOptions(f, o('CPU')); // tests sans carte graphique
    try { return await PoseLandmarker.createFromOptions(f, o('GPU')); } catch { return PoseLandmarker.createFromOptions(f, o('CPU')); }
  })().catch(e => { ia = null; throw e; });
}
const COTES = { gauche: { h: 23, k: 25, a: 27, e: 11, c: 13, p: 15 }, droite: { h: 24, k: 26, a: 28, e: 12, c: 14, p: 16 } };

let S = null; // essai en cours
async function lancer(fichier) {
  muet = !!fichier; dit = 0;
  const s = S = { fichier, images: [], photos: [], phase: 'place', vues: [] };
  $('#jauge i').style.width = 0; va('mesure'); dire('Je me prépare…', true);
  navigator.storage?.persist?.();
  const v = $('#video');
  try {
    if (fichier) { v.srcObject = null; v.src = s.url = URL.createObjectURL(fichier); }
    else {
      s.flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: reg.cam, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } });
      if (S !== s) return s.flux.getTracks().forEach(t => t.stop());
      v.src = ''; v.removeAttribute('src'); v.srcObject = s.flux;
    }
    s.pose = await charger(); if (S !== s) return;
    s.veille = await navigator.wakeLock?.request('screen').catch(() => null);
    v.playbackRate = 1; await v.play(); if (fichier) v.playbackRate = .5;
    v.onended = () => { if (S === s) s.phase === 'mesure' && s.images.length > 20 ? finir() : rater('La vidéo est trop courte, ou je ne vois pas bien la jambe de côté.'); };
  } catch (e) {
    if (S !== s) return;
    console.error(e);
    return rater(e.name === 'NotAllowedError' ? 'La caméra est bloquée. Touche l\'icône à gauche de l\'adresse, puis Autorisations, et autorise la caméra.'
      : fichier ? 'Je n\'arrive pas à lire cette vidéo. Essaie avec un fichier MP4.' : 'La caméra ou la mesure n\'a pas démarré. Ferme les autres applis, puis réessaie.');
  }
  const boucle = (now, meta) => {
    if (S !== s || s.phase === 'fini') return;
    // vidéo : on règle la vitesse de lecture pour voir environ une image toutes les 45 ms
    if (fichier) { const d = meta.mediaTime * 1000 - (s.avant ?? 0); s.avant = meta.mediaTime * 1000; if (d > 0) v.playbackRate = Math.max(.07, Math.min(1, v.playbackRate * Math.max(.5, Math.min(1.3, 45 / d)))); }
    try { image(s, v, fichier ? meta.mediaTime * 1000 : meta.captureTime ?? now); } catch (e) { console.error(e); return rater('La mesure s\'est arrêtée. Réessaie.'); }
    if (S === s) v.requestVideoFrameCallback(boucle);
  };
  v.requestVideoFrameCallback(boucle);
}
function rater(t) { arreter(); dire(t, true); $('#stop').textContent = 'Retour'; }
function arreter() {
  const s = S; S = null; $('#stop').textContent = 'Arrêter';
  if (!s) return;
  s.flux?.getTracks().forEach(t => t.stop()); s.veille?.release?.();
  const v = $('#video'); v.onended = null; v.pause(); v.srcObject = null; if (s.url) { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(s.url); }
}
$('#stop').onclick = () => va('accueil');

const DUREE = +new URLSearchParams(location.search).get('duree') || 20000; // ?duree= sert aux tests
function image(s, v, t) {
  const c = $('#vue'), z = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight)), L = Math.round(v.videoWidth * z), H = Math.round(v.videoHeight * z);
  if (!L) return;
  s.brut ??= new OffscreenCanvas(L, H); if (s.brut.width !== L || s.brut.height !== H) { s.brut.width = L; s.brut.height = H; }
  s.brut.getContext('2d', { willReadFrequently: false }).drawImage(v, 0, 0, L, H);
  if (c.width !== L || c.height !== H) { c.width = L; c.height = H; }
  const g = c.getContext('2d'); g.drawImage(s.brut, 0, 0);
  const p = s.pose.detect(s.brut).landmarks[0];
  const o = { t, n: (s.n = (s.n || 0) + 1) };
  if (p) for (const [nom, ix] of Object.entries(COTES)) {
    o[nom] = {}; let q = 0;
    for (const [k, i] of Object.entries(ix)) { const m = p[i]; if (k === 'h' || k === 'k' || k === 'a') q += m.visibility; if (m.visibility > .4) o[nom][k] = { x: m.x * L, y: m.y * H }; }
    o[nom].q = q;
  }
  s.vues.push(o); while (s.vues.length && t - s.vues[0].t > 2500) s.vues.shift();
  const som = k => s.vues.reduce((a, x) => a + (x[k]?.q || 0), 0), pres = som('gauche') > som('droite') ? 'gauche' : 'droite';
  const j = o[pres] || {};
  trace(g, j, L);
  const jauge = $('#jauge i');
  if (s.phase === 'place') {
    const pb = souci(s, p, j, pres, L, H, t);
    if (pb) { s.bon = null; dire(pb); return; }
    s.bon ??= t;
    if (t - s.bon > (s.fichier ? 300 : 3000)) { s.phase = 'mesure'; s.debut = t; s.images = []; dire('C\'est parti. Continue à pédaler normalement.', true); }
    else $('#consigne').textContent = 'Je te vois bien. Ça commence…';
    return;
  }
  s.images.push(o);
  jauge.style.width = Math.min(100, (t - s.debut) / DUREE * 100) + '%';
  // garder quelques images nettes du pied en bas, pour la photo du résultat
  const ys = s.vues.map(x => x[pres]?.a?.y).filter(Number.isFinite);
  if (j.a && j.a.y >= Math.max(...ys) - (Math.max(...ys) - Math.min(...ys)) * .05 && t - (s.dernierePhoto || -1e9) > 500 && s.photos.length < 30) {
    s.dernierePhoto = t; const k = new OffscreenCanvas(L, H); k.getContext('2d').drawImage(s.brut, 0, 0); s.photos.push({ o, k });
  }
  if (t - s.debut >= DUREE) finir();
}
function souci(s, p, j, cote, L, H, t) {
  if (!p) return 'Je ne te vois pas. Mets-toi dans le cadre.';
  const dedans = q => q && q.x > L * .01 && q.x < L * .99 && q.y > H * .01 && q.y < H * .99;
  const suivi = s.vues.filter(x => dedans(x[cote]?.a)).length / s.vues.length; // le pied doit rester visible sur tout le tour
  if (!dedans(j.a) || (s.vues.length > 5 && suivi < .85)) return 'Je ne vois pas bien ton pied. Recule ou baisse le téléphone.';
  if (!dedans(j.k) || !dedans(j.h) || !dedans(j.e)) return 'Je ne te vois pas en entier. Recule le téléphone.';
  const tronc = Math.hypot(j.e.x - j.h.x, j.e.y - j.h.y);
  if (Math.abs(p[11].x - p[12].x) * L > tronc * .6) return 'Mets le téléphone bien de côté, face au pédalier.';
  const a = s.vues.map(x => x[cote]?.a?.y).filter(Number.isFinite), jb = Math.hypot(j.k.x - j.a.x, j.k.y - j.a.y);
  if (t - s.vues[0].t < 1200 || Math.max(...a) - Math.min(...a) < jb * .4) return 'Je te vois. Pédale normalement.';
  return '';
}
function trace(g, j, L) {
  const e = Math.max(2, L / 220); g.lineWidth = e * 1.6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#d5341f';
  if (j.h && j.k && j.a) { g.beginPath(); g.moveTo(j.h.x, j.h.y); g.lineTo(j.k.x, j.k.y); g.lineTo(j.a.x, j.a.y); g.stroke(); }
  for (const q of [j.h, j.k, j.a]) if (q) { g.beginPath(); g.arc(q.x, q.y, e * 2.6, 0, 7); g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = e * .7; g.strokeStyle = '#121418'; g.stroke(); }
}
async function finir() {
  S.phase = 'fini'; // la caméra tourne encore pendant le calcul : ne pas finir deux fois
  const s = S, som = k => s.images.reduce((a, x) => a + (x[k]?.q || 0), 0), jeu = som('gauche') > som('droite') ? 'gauche' : 'droite';
  // Le côté réel se lit au sens du buste : tourné vers la gauche de l'image = jambe gauche devant la caméra.
  const sensBuste = s.images.reduce((a, x) => a + (x[jeu]?.e && x[jeu]?.h ? Math.sign(x[jeu].e.x - x[jeu].h.x) : 0), 0);
  const r = analyser(s.images.map(i => ({ ...i[jeu], t: i.t, n: i.n })));
  if (!r.ok) return rater(r.raison + (r.lent ? '' : ' Vérifie le cadrage, puis recommence.'));
  const f = x => pli(x.o[jeu].h, x.o[jeu].k, x.o[jeu].a), ph = s.photos.filter(x => x.o[jeu].h && x.o[jeu].k);
  if (!ph.length) return rater('Je n\'ai pas assez bien vu ta jambe. Recommence.');
  const ch = ph.reduce((m, x) => Math.abs(f(x) - r.bas) < Math.abs(f(m) - r.bas) ? x : m), j = ch.o[jeu];
  const med = g => mediane(s.images.map(i => i[jeu] && g(i)).filter(Number.isFinite));
  const e = {
    id: Date.now(), velo: reg.velo, mm: reg.mm[reg.velo] || 0, cote: sensBuste < 0 ? 'gauche' : 'droite', auto: r.bas, bas: r.bas,
    dispersion: r.dispersion, tours: r.tours, haut: r.haut, cadence: r.cadence, dos: r.dos, coude: r.coude, ips: r.ips, fiable: r.fiable,
    cadre: { x: med(i => i[jeu].h?.x) / ch.k.width, y: med(i => i[jeu].h?.y) / ch.k.height, l: med(i => i[jeu].k && i[jeu].a && Math.hypot(i[jeu].k.x - i[jeu].a.x, i[jeu].k.y - i[jeu].a.y)) / ch.k.height, r: ch.k.width / ch.k.height },
    points: { h: j.h, k: j.k, a: j.a }, origine: { h: j.h, k: j.k, a: j.a }, image: await ch.k.convertToBlob({ type: 'image/jpeg', quality: .85 }), genou: null, note: '', source: s.fichier ? 'vidéo' : 'caméra'
  };
  if (S !== s) return;
  await ecrire(e);
  dire(`Genou plié à ${nb(e.bas)}°. ${avis(e).titre}.`, true);
  arreter(); va('resultat', false); history.replaceState({ e: 'resultat' }, ''); resultat(e, true);
}

/* ---------- résultat ---------- */
async function resultat(e, deja) {
  if (!deja) va('resultat');
  const l = (await tous()).filter(x => x.velo === e.velo && x.id < e.id), c = avis(e);
  $('#res').innerHTML = `<p class="grand">${nb(e.bas, '°')}</p><p class="doux">Pli du genou, pédale en bas (jambe ${e.cote}, selle ${mmTxt(e.mm)})${e.bas !== e.auto ? ', points corrigés à la main' : ''}</p>
  ${regle([e.bas, ...l.slice(0, 5).map(x => x.bas)])}
  <p class="verdict ${c.etat}">${c.titre}</p><p>${c.action}</p><p>${html(compare(e, l[0]))}</p>
  <canvas id="photo"></canvas>
  <div class="ligne"><button class="btn clair" id="corriger">Corriger les points</button><button class="btn clair" id="annuler" hidden>Remettre d'origine</button></div>
  <div class="champ">Douleur au genou pendant l'essai<div class="notes10">${[...Array(11).keys()].map(n => `<button data-g="${n}" class="${e.genou === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <label class="champ">Ce que tu as ressenti<textarea id="note">${html(e.note)}</textarea></label>
  <table><tr><td>Pli du genou, pédale en haut</td><td>${nb(e.haut, '°')}</td></tr><tr><td>Buste par rapport au sol</td><td>${nb(e.dos, '°')}</td></tr><tr><td>Pli du coude</td><td>${nb(e.coude, '°')}</td></tr>
  <tr><td>Cadence</td><td>${nb(e.cadence)} tr/min</td></tr><tr><td>Tours mesurés</td><td>${e.tours} (écart ${e.dispersion.toFixed(1).replace('.', ',')}°)</td></tr></table>
  <div class="actions"><button class="btn gros" id="partager">Partager cet essai</button><button class="btn clair gros" id="suivant">Faire un autre essai</button></div>`;
  const bmp = await createImageBitmap(e.image), cv = $('#photo'); cv.width = bmp.width; cv.height = bmp.height;
  const g = cv.getContext('2d'); let bouge = false, pris = null;
  const peindre = () => { g.drawImage(bmp, 0, 0); trace(g, e.points, Math.min(bmp.width, 900)); };
  peindre();
  const maj = () => $('#annuler').hidden = e.bas === e.auto; maj();
  $('#corriger').onclick = async () => {
    bouge = !bouge; cv.classList.toggle('bouge', bouge);
    $('#corriger').textContent = bouge ? 'Valider les points' : 'Corriger les points';
    if (!bouge) { await ecrire(e); resultat(e, true); }
  };
  $('#annuler').onclick = async () => { e.points = structuredClone(e.origine); e.bas = e.auto; await ecrire(e); resultat(e, true); };
  const pos = ev => { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * cv.width / r.width, y: (ev.clientY - r.top) * cv.height / r.height }; };
  cv.onpointerdown = ev => {
    if (!bouge) return; const q = pos(ev), d = k => Math.hypot(e.points[k].x - q.x, e.points[k].y - q.y), k = ['h', 'k', 'a'].sort((a, b) => d(a) - d(b))[0];
    if (d(k) > cv.width * .15) return; pris = { k, dx: e.points[k].x - q.x, dy: e.points[k].y - q.y }; cv.setPointerCapture(ev.pointerId);
  };
  cv.onpointermove = ev => {
    if (!pris) return; const q = pos(ev); e.points = { ...e.points, [pris.k]: { x: q.x + pris.dx, y: q.y + pris.dy } };
    const P = e.points, O = e.origine; e.bas = e.auto + pli(P.h, P.k, P.a) - pli(O.h, O.k, O.a); $('.grand').textContent = nb(e.bas, '°'); peindre();
  };
  cv.onpointerup = cv.onpointercancel = () => pris = null;
  $$('[data-g]').forEach(b => b.onclick = () => { e.genou = e.genou === +b.dataset.g ? null : +b.dataset.g; ecrire(e); $$('[data-g]').forEach(x => x.classList.toggle('on', +x.dataset.g === e.genou)); });
  $('#note').oninput = ev => { e.note = ev.target.value; ecrire(e); };
  $('#suivant').onclick = () => { majPrep(); va('prep'); };
  $('#partager').onclick = async () => {
    const serie = [e, ...l.slice(0, 5)].map(x => `${quand(x.id)} : selle ${mmTxt(x.mm)}, jambe ${x.cote}, pli en bas ${x.bas.toFixed(1)}° (lecture auto ${x.auto.toFixed(1)}°, écart ${x.dispersion.toFixed(1)}°, ${x.tours} tours), en haut ${nb(x.haut, '°')}, buste ${nb(x.dos, '°')}, coude ${nb(x.coude, '°')}, ${nb(x.cadence)} tr/min${x.genou != null ? `, douleur genou ${x.genou}/10` : ''}${x.note ? `, ressenti : ${x.note}` : ''}`);
    const texte = `Essais de position, ${e.velo}\n` + serie.join('\n'), b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)), f = new File([b], 'essai-position.jpg', { type: 'image/jpeg' });
    try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f], text: texte }); } catch (x) { if (x.name === 'AbortError') return; }
    await navigator.clipboard?.writeText(texte).catch(() => {}); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    $('#partager').textContent = 'Image enregistrée, texte copié';
  };
}

history.replaceState({ e: 'accueil' }, ''); accueil();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
