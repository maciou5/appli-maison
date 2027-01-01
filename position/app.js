import { analyser, bascule, ceinture, conseil, mediane, pli } from './calc.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const html = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nb = (v, u = '') => Number.isFinite(v) ? Math.round(v) + u : '–';
const reg = JSON.parse(localStorage.getItem('position.reglages') || '{}');
reg.velo ??= 'Graxx'; reg.cam ??= 'environment';
const garder = () => localStorage.setItem('position.reglages', JSON.stringify(reg));

/* ---------- mémoire du téléphone ---------- */
const base = new Promise((ok, non) => {
  const r = indexedDB.open('position', 2);
  r.onupgradeneeded = () => { for (const n of ['essais', 'tests']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error);
});
const bd = async (nom, mode, f) => { const d = await base; return new Promise((ok, non) => { const q = f(d.transaction(nom, mode).objectStore(nom)); q.onsuccess = () => ok(q.result); q.onerror = () => non(q.error); }); };
const lire = async nom => (await bd(nom, 'readonly', s => s.getAll())).sort((a, b) => a.id - b.id);
const ecrire = e => bd('essais', 'readwrite', s => s.put(e)), ecrireTest = t => bd('tests', 'readwrite', s => s.put(t));

// Un test = un réglage du vélo. Valeurs comptées depuis le réglage de départ (0).
const REGLAGES = [
  { k: 'h', nom: 'Hauteur de selle', court: 'selle', u: 'mm', pas: 1, plus: 'plus haut', moins: 'plus bas' },
  { k: 'a', nom: 'Avancée de selle', court: 'avancée', u: 'mm', pas: 1, plus: 'vers l\'avant', moins: 'vers l\'arrière' },
  { k: 'b', nom: 'Inclinaison du bec', court: 'bec', u: '°', pas: 1, plus: 'bec levé', moins: 'bec baissé' },
  { k: 'c', nom: 'Cales', court: 'cales', u: 'mm', pas: 1, plus: 'vers les orteils', moins: 'vers le talon' }
];
const signe = (v, u) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + (u === '°' ? '°' : ' ' + u);
const VUES = ['jambe droite', 'jambe gauche', 'derrière', 'face'];
// Essais de la première version : on les range par vélo, hauteur de selle et jour.
async function ranger() {
  const e = await lire('essais'), g = new Map();
  for (const x of e.filter(x => !x.test)) { const c = [x.velo, x.mm, new Date(x.id).toDateString()].join(); g.has(c) ? g.get(c).push(x) : g.set(c, [x]); }
  for (const l of g.values()) {
    const d = l[l.length - 1], t = { id: l[0].id, velo: d.velo, reg: { h: d.mm || 0, a: 0, b: 0, c: 0 }, autre: '', genou: l.findLast(x => x.genou != null)?.genou ?? null, note: l.map(x => x.note).filter(Boolean).join('\n') };
    await ecrireTest(t); for (const x of l) { x.test = t.id; x.vue = 'jambe ' + x.cote; await ecrire(x); }
  }
}
const pret = ranger();
// Tous les tests d'un vélo, numérotés, avec leurs vidéos et la valeur retenue pour chaque vue.
async function testsDe(velo) {
  await pret; const e = await lire('essais');
  return (await lire('tests')).filter(t => t.velo === velo).map((t, i) => {
    const v = e.filter(x => x.test === t.id), val = {};
    for (const n of VUES) { const l = v.filter(x => x.vue === n && !x.ecarte), f = l.filter(x => x.fiable), q = (f.length ? f : l).map(x => n.startsWith('jambe') ? x.bas : x.bassin).filter(Number.isFinite); if (q.length) val[n] = { v: mediane(q), sur: !!f.length, der: (f.length ? f : l).at(-1) }; }
    const j = VUES.slice(0, 2).map(n => val[n]).filter(Boolean);
    return { ...t, n: i + 1, videos: v, val, pli: j.length ? j.reduce((s, x) => s + x.v, 0) / j.length : NaN, sur: j.some(x => x.sur) };
  });
}
const nu = ({ n, videos, val, pli, sur, ...t }) => t;

/* ---------- écrans ---------- */
let ecran = 'accueil';
function va(nom, hist = true) {
  if (ecran === 'mesure' && nom !== 'mesure') arreter();
  if (nom === ecran) hist = false;
  ecran = nom; $$('main').forEach(m => m.hidden = m.id !== nom); scrollTo(0, 0);
  if (hist) nom === 'accueil' ? history.replaceState({ e: nom }, '') : history.pushState({ e: nom }, '');
  if (nom === 'accueil') accueil(); if (nom === 'test') pageTest();
}
// Retour du téléphone : un cran en arrière (mesure, prép. ou résultat -> test -> accueil).
const avant = () => { file = []; va(ecran === 'test' || ecran === 'accueil' ? 'accueil' : 'test', false); };
addEventListener('popstate', avant);
$$('[data-va]').forEach(b => b.onclick = () => history.state?.e === 'accueil' ? avant() : history.back());
$('#aideBtn').onclick = () => $('#aide').showModal();

function regle(points, petit) { // l'échelle du pli du genou : l'élément qui revient partout
  const X = v => 6 + (Math.max(15, Math.min(50, v)) - 15) / 35 * 340, h = petit ? 14 : 66, y = petit ? 7 : 26;
  const r = (a, b, c) => `<rect x="${X(a)}" y="${y - (petit ? 4 : 9)}" width="${X(b) - X(a)}" height="${petit ? 8 : 18}" fill="${c}"/>`;
  return `<svg class="regle" viewBox="0 0 360 ${h}" role="img" aria-label="Échelle du pli du genou">
  <line x1="6" x2="354" y1="${y}" y2="${y}" stroke="#a9a49a" stroke-width="2"/>${r(30, 40, '#cfe3d4')}${r(35, 38, '#2e7a4d')}
  ${petit ? '' : [20, 30, 40, 50].map(v => `<text x="${X(v)}" y="50" text-anchor="middle">${v}°</text>`).join('') + '<text x="6" y="65">selle trop haute</text><text x="354" y="65" text-anchor="end">selle trop basse</text>'}
  ${points.map((v, i) => `<circle cx="${X(v)}" cy="${y}" r="${i ? 5 : petit ? 6 : 10}" fill="${i ? '#fff' : '#121418'}" stroke="${i ? '#5d626a' : '#fff'}" stroke-width="2"/>`).reverse().join('')}</svg>`;
}
const avis = e => e.fiable ? conseil(e.bas) : { etat: 'limite', titre: 'Mesure peu sûre', action: e.source === 'caméra' && e.ips < 15 ? 'Le téléphone suit trop lentement en direct. Filme 30 secondes avec l\'appareil photo, puis ajoute la vidéo.' : 'La jambe a été mal vue par moments. Refais une vidéo avec plus de lumière avant de toucher à la selle.' };
const avisTest = t => t.sur ? conseil(t.pli) : { etat: 'limite', titre: 'Mesure peu sûre', action: 'Ajoute une vidéo de côté mieux éclairée avant de toucher à la selle.' };
const jour = id => new Date(id).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const memeCadre = (a, b) => a && b && Math.abs(a.l / b.l - 1) <= .06 && Math.hypot(a.x - b.x, a.y - b.y) <= .05 && Math.abs(a.r - b.r) <= .05;
const change = (t, p) => REGLAGES.map(r => ({ r, d: (t.reg[r.k] || 0) - (p?.reg[r.k] || 0) })).filter(x => x.d).map(x => `${x.r.court} ${signe(x.d, x.r.u)}`).concat(t.autre && t.autre !== p?.autre ? [t.autre] : []);
const resume = t => REGLAGES.filter(r => t.reg[r.k]).map(r => `${r.court} ${signe(t.reg[r.k], r.u)}`).concat(t.autre || []).join(', ') || 'réglage de départ';
function compare(t, p) { // sur la lecture automatique, et seulement à cadrage identique (5° d'écart possible sinon)
  if (!p) return '';
  const l = [];
  for (const n of VUES.slice(0, 2)) if (t.val[n] && p.val[n]) {
    const a = t.val[n].der, b = p.val[n].der, d = a.auto - b.auto;
    l.push(!memeCadre(a.cadre, b.cadre) ? `${n} : le téléphone a bougé, pas de comparaison sûre` : Math.abs(d) < 2 ? `${n} : pli presque identique` : `${n} : genou ${Math.abs(d).toFixed(0)}° ${d > 0 ? 'plus' : 'moins'} plié`);
  }
  const a = t.val['derrière'], b = p.val['derrière'];
  if (a && b) l.push(Math.abs(a.v - b.v) < 1 ? 'bassin : bascule presque identique' : `bassin : bascule ${Math.abs(a.v - b.v).toFixed(0)}° ${a.v < b.v ? 'de moins' : 'de plus'}`);
  return l.length ? `<p class="doux">Par rapport au test ${p.n}, ${l.join(' ; ')}.</p>` : '';
}
const image64 = (img, b) => { img.src = URL.createObjectURL(b); img.onload = () => URL.revokeObjectURL(img.src); };
const chiffre = (n, x) => n === 'face' ? 'photo' : Number.isFinite(x) ? (n.startsWith('jambe') ? '' : '±') + nb(x, '°') : 'photo';

async function accueil() {
  $$('[data-velo]').forEach(b => b.classList.toggle('on', b.dataset.velo === reg.velo));
  const l = (await testsDe(reg.velo)).reverse(), m = l.filter(t => Number.isFinite(t.pli)), d = m[0];
  if (d) {
    const c = avisTest(d);
    $('#bilan').innerHTML = `<p class="doux">Test ${d.n}, ${html(resume(d))}</p><p class="verdict ${c.etat}">${c.titre}</p><p>${c.action}</p>${regle(m.slice(0, 6).map(t => t.pli))}<p class="doux">Point noir : test ${d.n}.${m[1] ? ' Points blancs : les tests d\'avant.' : ''}</p>`;
  } else $('#bilan').innerHTML = `<p class="verdict">Pas encore de mesure</p><p>Un test, c'est un réglage du vélo et toutes les vidéos filmées avec.</p>${regle([])}`;
  $('#titreTests').hidden = !l.length;
  const z = $('#liste'); z.innerHTML = '';
  for (const t of l) {
    const b = document.createElement('button'), ph = t.videos.at(-1); b.className = 'essai';
    b.innerHTML = `${ph ? '<img alt="">' : '<i class="vide"></i>'}<span><b>Test ${t.n}</b><br>${html(resume(t))}<br><small>${jour(t.id)}${t.genou != null ? `, douleur ${t.genou}/10` : ''}</small></span>
    <ul>${VUES.filter(n => t.videos.some(v => v.vue === n)).map(n => `<li>${n}<strong>${chiffre(n, t.val[n]?.v)}</strong></li>`).join('') || '<li>aucune vidéo</li>'}</ul>`;
    if (ph) image64(b.querySelector('img'), ph.image); b.onclick = () => ouvrirTest(t.id); z.append(b);
  }
}
$$('[data-velo]').forEach(b => b.onclick = () => { reg.velo = b.dataset.velo; garder(); accueil(); });
$('#nouveau').onclick = async () => {
  const l = await testsDe(reg.velo), p = l.at(-1);
  if (p && !p.videos.length) return ouvrirTest(p.id); // test encore vide : on le reprend
  const t = { id: Date.now(), velo: reg.velo, reg: { h: 0, a: 0, b: 0, c: 0, ...p?.reg }, autre: p?.autre || '', genou: null, note: '' };
  await ecrireTest(t); ouvrirTest(t.id);
};

/* ---------- un test ---------- */
let courant = null, soucis = [];
async function ouvrirTest(id, hist = true) { courant = id; soucis = []; va('test', hist); }
async function pageTest() {
  let t, p;
  const charge = async () => { const l = await testsDe(reg.velo), i = l.findIndex(x => x.id === courant); t = l[i]; p = l[i - 1]; };
  await charge(); if (!t) return va('accueil', false);
  $('#tTitre').textContent = `Test ${t.n}`;
  const c = Number.isFinite(t.pli) ? avisTest(t) : null;
  const films = `<h2>Vidéos</h2><div id="tVideos"></div>
  <div class="actions"><button class="btn gros" id="ajouter">Ajouter des vidéos</button><button class="btn clair gros" id="direct">Filmer en direct</button></div>
  <p class="doux">Tu peux en choisir plusieurs d'un coup. L'appli reconnaît la jambe droite, la gauche et la vue de derrière.</p>`;
  const reglages = `<h2>Réglages du vélo</h2><p class="doux" id="diff"></p>
  ${REGLAGES.map(r => `<div class="reglage"><span>${r.nom}<small data-sens="${r.k}"></small></span><span class="pas"><button data-r="${r.k}" data-d="-${r.pas}" aria-label="${r.nom}, ${r.moins}">−</button><output data-v="${r.k}"></output><button data-r="${r.k}" data-d="${r.pas}" aria-label="${r.nom}, ${r.plus}">+</button></span></div>`).join('')}
  <label class="champ">Autre changement (potence, cintre, selle…)<input id="autre" value="${html(t.autre)}" autocomplete="off"></label>`;
  $('#tCorps').innerHTML = `
  ${c ? `<p class="verdict ${c.etat}">${c.titre}</p><p>${c.action}</p>${regle([t.pli, ...(p && Number.isFinite(p.pli) ? [p.pli] : [])])}${compare(t, p)}` : ''}
  ${soucis.map(x => `<p class="alerte"><b>${html(x.nom)}</b> : ${html(x.raison)}</p>`).join('')}
  ${t.videos.length ? films + reglages : reglages + films}
  <div class="champ">Douleur au genou pendant ce test<div class="notes10">${[...Array(11).keys()].map(n => `<button data-g="${n}" class="${t.genou === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <label class="champ">Ce que tu as ressenti<textarea id="note">${html(t.note)}</textarea></label>
  <button class="btn clair gros" id="partager">Partager ce test</button>`;
  const z = $('#tVideos');
  if (!t.videos.length) z.innerHTML = '<p>Aucune vidéo pour ce réglage.</p>';
  for (const n of VUES) for (const e of t.videos.filter(v => v.vue === n)) {
    const b = document.createElement('button'); b.className = 'essai video' + (e.ecarte ? ' ecarte' : '');
    b.innerHTML = `<img alt=""><span><b>${n[0].toUpperCase() + n.slice(1)}</b><br><small>${e.ecarte ? 'non comptée' : n.startsWith('jambe') ? (e.fiable ? 'pli du genou, pédale en bas' : 'mesure peu sûre') : Number.isFinite(e.bassin) ? 'bascule du bassin' : 'image gardée, pas de mesure'}</small></span><strong>${chiffre(n, n.startsWith('jambe') ? e.bas : e.bassin)}</strong>`;
    image64(b.querySelector('img'), e.image); b.onclick = () => resultat(e); z.append(b);
  }
  const maj = () => {
    for (const r of REGLAGES) { const v = t.reg[r.k] || 0; $(`[data-v="${r.k}"]`).textContent = signe(v, r.u); $(`[data-sens="${r.k}"]`).textContent = v > 0 ? r.plus : v < 0 ? r.moins : 'départ'; }
    const d = change(t, p); $('#diff').textContent = !p ? 'Ton réglage de départ vaut 0. Note ici ce que tu as changé.' : d.length ? `Changé depuis le test ${p.n} : ${d.join(', ')}.` : `Comme le test ${p.n}. Note ici ce que tu as changé.`;
  };
  maj(); const sauve = () => ecrireTest(nu(t));
  $$('[data-r]').forEach(b => b.onclick = () => { t.reg[b.dataset.r] = (t.reg[b.dataset.r] || 0) + +b.dataset.d; sauve(); maj(); });
  $('#autre').oninput = ev => { t.autre = ev.target.value.trim(); sauve(); maj(); };
  $('#note').oninput = ev => { t.note = ev.target.value; sauve(); };
  $$('[data-g]').forEach(b => b.onclick = () => { t.genou = t.genou === +b.dataset.g ? null : +b.dataset.g; sauve(); $$('[data-g]').forEach(x => x.classList.toggle('on', +x.dataset.g === t.genou)); });
  $('#ajouter').onclick = () => $('#fichier').click();
  $('#direct').onclick = () => { majPrep(); va('prep'); charger().catch(() => {}); };
  $('#partager').onclick = () => partager(t, p);
}
async function partager(t, p) {
  const ligne = e => `- ${e.vue}${e.ecarte ? ' (non comptée)' : ''} : ` + (e.vue.startsWith('jambe') ? `pli en bas ${e.bas.toFixed(1)}° (lecture auto ${e.auto.toFixed(1)}°, écart ${e.dispersion.toFixed(1)}°, ${e.tours} tours${e.fiable ? '' : ', peu sûr'}), en haut ${nb(e.haut, '°')}, buste ${nb(e.dos, '°')}, coude ${nb(e.coude, '°')}, ${nb(e.cadence)} tr/min` : Number.isFinite(e.bassin) ? `bascule du bassin ±${e.bassin.toFixed(1)}°` : 'image seule');
  const bloc = x => `Test ${x.n} (${x.velo}, ${jour(x.id)}) : ${resume(x)}${x.genou != null ? `, douleur genou ${x.genou}/10` : ''}\n${x.videos.map(ligne).join('\n')}${x.note ? `\nRessenti : ${x.note}` : ''}`;
  const texte = bloc(t) + (p ? `\n\nAvant :\n${bloc(p)}` : ''), fs = [];
  for (const e of t.videos.filter(v => !v.ecarte)) { const c = document.createElement('canvas'); await dessiner(c, e); fs.push(new File([await new Promise(r => c.toBlob(r, 'image/jpeg', .9))], `test-${t.n}-${e.vue.replace(' ', '-').normalize('NFD').replace(/[^a-z-]/g, '')}-${fs.length + 1}.jpg`, { type: 'image/jpeg' })); }
  const d = fs.length ? { files: fs, text: texte } : { text: texte };
  try { if (navigator.canShare?.(d)) return await navigator.share(d); } catch (x) { if (x.name === 'AbortError') return; }
  await navigator.clipboard?.writeText(texte).catch(() => {});
  for (const f of fs) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }
  $('#partager').textContent = fs.length ? 'Images enregistrées, texte copié' : 'Texte copié';
}

/* ---------- filmer, importer ---------- */
const majPrep = () => $$('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === reg.cam));
$$('[data-cam]').forEach(b => b.onclick = () => { reg.cam = b.dataset.cam; garder(); majPrep(); });
$('#demarrer').onclick = () => lancer(null);
let file = [], nFile = 0;
$('#fichier').onchange = e => { file = [...e.target.files]; nFile = file.length; e.target.value = ''; soucis = []; if (nFile) lancer(file.shift()); };
function suite() { // vidéo suivante, ou retour au test
  if (file.length) return lancer(file.shift());
  va('test', false); history.replaceState({ e: 'test' }, '');
}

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
  const s = S = { fichier, images: [], photos: [], phase: 'place', vues: [], pentes: [] };
  $('#jauge i').style.width = 0; va('mesure'); dire('Je me prépare…', true);
  $('#lot').textContent = fichier && nFile > 1 ? `Vidéo ${nFile - file.length} sur ${nFile}` : '';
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
    v.onended = () => { if (S === s) s.phase === 'mesure' && (s.images.length > 20 || s.pentes.length > 30) ? finir() : rater('Vidéo trop courte, ou tu n\'es pas visible de la tête aux pieds.'); };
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
function rater(t) {
  const s = S; arreter();
  if (s?.fichier) { soucis.push({ nom: s.fichier.name, raison: t }); return suite(); }
  dire(t, true); $('#stop').textContent = 'Retour'; }
function arreter() {
  const s = S; S = null; $('#stop').textContent = 'Arrêter';
  if (!s) return;
  s.flux?.getTracks().forEach(t => t.stop()); s.veille?.release?.();
  const v = $('#video'); v.onended = null; v.pause(); v.srcObject = null; if (s.url) { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(s.url); }
}
$('#stop').onclick = () => { file = []; va('test', false); history.replaceState({ e: 'test' }, ''); };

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
  // vue : épaules écartées dans l'image = de dos ou de face ; épaule gauche à gauche de l'image = de dos
  if (p) { const tr = Math.hypot((p[11].x + p[12].x - p[23].x - p[24].x) / 2 * L, (p[11].y + p[12].y - p[23].y - p[24].y) / 2 * H); o.large = (p[12].x - p[11].x) * L / tr; }
  s.vues.push(o); while (s.vues.length && t - s.vues[0].t > 2500) s.vues.shift();
  const som = k => s.vues.reduce((a, x) => a + (x[k]?.q || 0), 0), pres = som('gauche') > som('droite') ? 'gauche' : 'droite';
  const j = o[pres] || {};
  const large = mediane(s.vues.map(x => x.large).filter(Number.isFinite));
  const vue = s.phase === 'mesure' ? s.vue : Math.abs(large) > .5 ? (large > 0 ? 'derrière' : 'face') : 'côté';
  if (vue === 'côté') trace(g, j, L);
  const jauge = $('#jauge i');
  if (s.phase === 'place') {
    const pb = souci(s, p, j, pres, L, H, t, vue, large);
    if (pb) { s.bon = null; dire(pb); return; }
    s.bon ??= t;
    if (t - s.bon > (s.fichier ? 300 : 3000)) { s.phase = 'mesure'; s.vue = vue; s.debut = t; s.images = []; dire('C\'est parti. Continue à pédaler normalement.', true); }
    else $('#consigne').textContent = 'Je te vois bien. Ça commence…';
    return;
  }
  if (vue !== 'côté') {
    jauge.style.width = Math.min(100, (t - s.debut) / DUREE * 100) + '%';
    dosImage(s, p, L, H, vue); if (t - s.debut >= DUREE) finirDos(); return;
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
function souci(s, p, j, cote, L, H, t, vue, large) {
  if (!p) return 'Je ne te vois pas. Mets-toi dans le cadre.';
  const dedans = q => q && q.x > L * .01 && q.x < L * .99 && q.y > H * .01 && q.y < H * .99;
  if (vue !== 'côté') return t - s.vues[0].t < 1200 || ![11, 12, 23, 24].every(i => p[i].visibility > .5 && dedans({ x: p[i].x * L, y: p[i].y * H })) ? 'Je dois voir ton dos et ton bassin en entier.' : '';
  const suivi = s.vues.filter(x => dedans(x[cote]?.a)).length / s.vues.length; // le pied doit rester visible sur tout le tour
  if (!dedans(j.a) || (s.vues.length > 5 && suivi < .85)) return 'Je ne vois pas bien ton pied. Recule ou baisse le téléphone.';
  if (!dedans(j.k) || !dedans(j.h) || !dedans(j.e)) return 'Je ne te vois pas en entier. Recule le téléphone.';
  if (Math.abs(large) > .32) return 'Mets le téléphone bien de côté, ou juste derrière toi.';
  const a = s.vues.map(x => x[cote]?.a?.y).filter(Number.isFinite), jb = Math.hypot(j.k.x - j.a.x, j.k.y - j.a.y);
  if (t - s.vues[0].t < 1200 || Math.max(...a) - Math.min(...a) < jb * .4) return 'Je te vois. Pédale normalement.';
  return '';
}
function trace(g, j, L) {
  const e = Math.max(2, L / 220); g.lineWidth = e * 1.6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#d5341f';
  if (j.h && j.k && j.a) { g.beginPath(); g.moveTo(j.h.x, j.h.y); g.lineTo(j.k.x, j.k.y); g.lineTo(j.a.x, j.a.y); g.stroke(); }
  for (const q of [j.h, j.k, j.a]) if (q) { g.beginPath(); g.arc(q.x, q.y, e * 2.6, 0, 7); g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = e * .7; g.strokeStyle = '#121418'; g.stroke(); }
}
function dosImage(s, p, L, H, vue) {
  s.nDos = (s.nDos || 0) + 1; let r = null, x0, y0;
  if (p && vue === 'derrière') {
    const xs = [p[23].x * L, p[24].x * L].sort((a, b) => a - b), hy = (p[23].y + p[24].y) / 2 * H, tr = hy - (p[11].y + p[12].y) / 2 * H;
    x0 = Math.max(0, Math.round(xs[0])); y0 = Math.max(0, Math.round(hy - tr * .5)); const w = Math.round(xs[1]) - x0, h = Math.round(hy + tr * .05) - y0;
    if (w > 30 && h > 20 && x0 + w <= L && y0 + h <= H) { r = ceinture(s.brut.getContext('2d').getImageData(x0, y0, w, h).data, w, h, tr); if (r) r.ligne = [x0 - w, y0 + r.b - r.a * w, x0 + w * 2, y0 + r.b + r.a * w * 2]; }
  }
  s.pentes.push(r ? r.angle : null);
  const e = r ? Math.abs(r.angle - mediane(s.pentes.filter(Number.isFinite))) : -1; // on garde l'image la plus penchée
  if (!s.photoDos || e > s.photoDos.e && s.nDos > 15) { const k = s.photoDos?.k ?? new OffscreenCanvas(L, H); k.getContext('2d').drawImage(s.brut, 0, 0); s.photoDos = { k, e, ligne: r?.ligne }; }
}
async function finirDos() {
  const s = S; s.phase = 'fini'; const b = s.vue === 'derrière' ? bascule(s.pentes) : NaN;
  const e = { id: Date.now(), test: courant, velo: reg.velo, vue: s.vue, bassin: b, fiable: Number.isFinite(b), ligne: Number.isFinite(b) ? s.photoDos.ligne : null, image: await s.photoDos.k.convertToBlob({ type: 'image/jpeg', quality: .85 }), source: s.fichier ? 'vidéo' : 'caméra' };
  if (S !== s) return; await ecrire(e);
  dire(Number.isFinite(b) ? `Le bassin bascule de ${nb(b)}° de chaque côté.` : 'Image gardée. Je ne peux pas mesurer le bassin sur cette vue.', true); arreter();
  if (s.fichier) suite(); else { history.replaceState({ e: 'resultat' }, ''); resultat(e, true); }
}
async function finir() {
  if (S.vue !== 'côté') return finirDos();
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
    id: Date.now(), test: courant, velo: reg.velo, vue: sensBuste < 0 ? 'jambe gauche' : 'jambe droite', auto: r.bas, bas: r.bas,
    dispersion: r.dispersion, tours: r.tours, haut: r.haut, cadence: r.cadence, dos: r.dos, coude: r.coude, ips: r.ips, fiable: r.fiable,
    cadre: { x: med(i => i[jeu].h?.x) / ch.k.width, y: med(i => i[jeu].h?.y) / ch.k.height, l: med(i => i[jeu].k && i[jeu].a && Math.hypot(i[jeu].k.x - i[jeu].a.x, i[jeu].k.y - i[jeu].a.y)) / ch.k.height, r: ch.k.width / ch.k.height },
    points: { h: j.h, k: j.k, a: j.a }, origine: { h: j.h, k: j.k, a: j.a }, image: await ch.k.convertToBlob({ type: 'image/jpeg', quality: .85 }), source: s.fichier ? 'vidéo' : 'caméra'
  };
  if (S !== s) return;
  await ecrire(e);
  dire(`Genou plié à ${nb(e.bas)}°. ${avis(e).titre}.`, true);
  arreter();
  if (s.fichier) suite(); else { history.replaceState({ e: 'resultat' }, ''); resultat(e, true); }
}

/* ---------- une vidéo ---------- */
async function dessiner(cv, e) {
  const bmp = await createImageBitmap(e.image); cv.width = bmp.width; cv.height = bmp.height; const g = cv.getContext('2d');
  const peindre = () => { g.drawImage(bmp, 0, 0); if (e.points) trace(g, e.points, Math.min(bmp.width, 900)); else if (e.ligne) { g.strokeStyle = '#d5341f'; g.lineWidth = Math.max(3, bmp.width / 160); g.lineCap = 'round'; g.beginPath(); g.moveTo(e.ligne[0], e.ligne[1]); g.lineTo(e.ligne[2], e.ligne[3]); g.stroke(); } };
  peindre(); return peindre;
}
async function resultat(e, deja) {
  va('resultat', !deja);
  const tests = await testsDe(e.velo), t = tests.find(x => x.id === e.test), cote = e.vue.startsWith('jambe'), c = cote ? avis(e) : null;
  $('#rTitre').textContent = `Test ${t.n}, ${e.vue}`;
  $('#res').innerHTML = (cote ? `<p class="grand">${nb(e.bas, '°')}</p><p class="doux">Pli du genou, pédale en bas${e.bas !== e.auto ? ', points corrigés à la main' : ''}</p>${regle([e.bas])}<p class="verdict ${c.etat}">${c.titre}</p><p>${c.action}</p>`
    : Number.isFinite(e.bassin) ? `<p class="grand">±${nb(e.bassin, '°')}</p><p>Le haut du cuissard penche d'environ ${nb(e.bassin, '°')} de chaque côté quand tu pédales. Moins il y en a, mieux c'est : une selle trop haute fait basculer le bassin.</p>`
    : `<p class="verdict">Image gardée</p><p>${e.vue === 'face' ? 'L\'appli ne mesure rien de face. Partage le test pour faire regarder l\'image.' : 'Je n\'ai pas vu la ceinture du cuissard. Filme-toi le bas du dos visible, maillot remonté.'}</p>`) + `
  <canvas id="photo"></canvas>
  ${cote ? '<div class="ligne"><button class="btn clair" id="corriger">Corriger les points</button><button class="btn clair" id="annuler" hidden>Remettre d\'origine</button></div>' : ''}
  ${cote ? `<table><tr><td>Pli du genou, pédale en haut</td><td>${nb(e.haut, '°')}</td></tr><tr><td>Buste par rapport au sol</td><td>${nb(e.dos, '°')}</td></tr><tr><td>Pli du coude</td><td>${nb(e.coude, '°')}</td></tr>
  <tr><td>Cadence</td><td>${nb(e.cadence)} tr/min</td></tr><tr><td>Tours mesurés</td><td>${e.tours} (écart ${e.dispersion.toFixed(1).replace('.', ',')}°)</td></tr></table>` : ''}
  <label class="champ">Cette vidéo appartient au<select id="ranger">${tests.map(x => `<option value="${x.id}"${x.id === e.test ? ' selected' : ''}>Test ${x.n} (${html(resume(x))})</option>`).join('')}</select></label>
  <button class="btn clair gros" id="ecarter">${e.ecarte ? 'Compter cette vidéo' : 'Ne pas compter cette vidéo'}</button>`;
  const cv = $('#photo'), peindre = await dessiner(cv, e);
  $('#ranger').onchange = async ev => { e.test = courant = +ev.target.value; await ecrire(e); resultat(e, true); };
  $('#ecarter').onclick = async () => { e.ecarte = !e.ecarte; await ecrire(e); $('#ecarter').textContent = e.ecarte ? 'Compter cette vidéo' : 'Ne pas compter cette vidéo'; };
  if (!cote) return;
  let bouge = false, pris = null; $('#annuler').hidden = e.bas === e.auto;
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
}

history.replaceState({ e: 'accueil' }, ''); accueil();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
