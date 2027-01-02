import { analyser, bascule, ceinture, conseil, conseilTest, correction, DEBOUT, mediane, pli, SELLE } from './calc.js?v=17';
import { GUIDES, MESURES } from './guides.js?v=17';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const html = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nb = (v, u = '') => Number.isFinite(v) ? Math.round(v) + u : '–';
const reg = JSON.parse(localStorage.getItem('position.reglages') || '{}');
reg.velo ??= 'Graxx'; reg.cam ??= 'environment';
const garder = () => localStorage.setItem('position.reglages', JSON.stringify(reg));

/* ---------- mémoire du téléphone ---------- */
const base = new Promise((ok, non) => {
  const r = indexedDB.open('position', 3);
  r.onupgradeneeded = () => { for (const n of ['essais', 'tests', 'fiche']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error);
});
const bd = async (nom, mode, f) => { const d = await base; return new Promise((ok, non) => { const q = f(d.transaction(nom, mode).objectStore(nom)); q.onsuccess = () => ok(q.result); q.onerror = () => non(q.error); }); };
const lire = async nom => (await bd(nom, 'readonly', s => s.getAll())).sort((a, b) => a.id > b.id ? 1 : -1);
const ecrire = e => bd('essais', 'readwrite', s => s.put(e)), ecrireTest = t => bd('tests', 'readwrite', s => s.put(t));

// Un test = un réglage du vélo. Valeurs comptées depuis le réglage de départ (0).
const REGLAGES = [
  { k: 'h', nom: 'Hauteur de selle', court: 'selle', u: 'mm', pas: 1, plus: 'plus haut', moins: 'plus bas' },
  { k: 'a', nom: 'Avancée de selle', court: 'avancée', u: 'mm', pas: 1, plus: 'vers l\'avant', moins: 'vers l\'arrière' },
  { k: 'b', nom: 'Inclinaison du bec', court: 'bec', u: '°', pas: 1, plus: 'bec levé', moins: 'bec baissé' },
  { k: 'c', nom: 'Cales', court: 'cales', u: 'mm', pas: 1, plus: 'vers les orteils', moins: 'vers le talon' }
];
const signe = (v, u) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + (u === '°' ? '°' : ' ' + u);
const VUES = ['jambe droite', 'jambe gauche', 'derrière', 'face', 'debout'];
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
// Un même réglage refilmé un autre jour : seules les vidéos du dernier jour comptent (le téléphone a bougé entre-temps).
const memeJour = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
// Tous les tests d'un vélo, numérotés, avec leurs vidéos et la valeur retenue pour chaque vue.
async function testsDe(velo) {
  // un essai fait avant la numérotation de Claude ne doit pas prendre le numéro d'un vrai test
  await pret; const e = await lire('essais'), fi = await fiche(velo); let num = 0;
  const l = (await lire('tests')).filter(t => t.velo === velo && !t.masque).map((t, i, T) => {
    const rang = t.num ?? num + 1, bis = t.num == null && T.slice(i + 1).some(x => x.num != null && x.num <= rang);
    const v = e.filter(x => x.test === t.id), val = {};
    for (const n of VUES) { const w = v.filter(x => x.vue === n && !x.ecarte), l = w.filter(x => memeJour(x.id, w.at(-1).id)), f = l.filter(x => x.fiable), q = (f.length ? f : l).map(x => n.startsWith('jambe') || n === 'debout' ? x.bas : x.bassin).filter(Number.isFinite); if (q.length) val[n] = { v: mediane(q), pied: mediane((f.length ? f : l).map(x => x.pied).filter(Number.isFinite)), cadence: mediane((f.length ? f : l).map(x => x.cadence).filter(Number.isFinite)), nb: q.length, marge: q.length > 1 ? Math.max(...q) - Math.min(...q) : NaN, sur: !!f.length, der: (f.length ? f : l).at(-1) }; }
    const j = VUES.slice(0, 2).map(n => val[n]).filter(Boolean);
    if (!bis) num = rang;
    return { ...t, bis, rang, n: bis ? `${num || 1} bis` : rang, videos: v, val, pli: j.length ? j.reduce((s, x) => s + x.v, 0) / j.length : NaN, sur: j.some(x => x.sur) };
  });
  // la lecture debout vaut pour les tests du même jour ; la hauteur de selle se déduit du réglage
  for (const t of l) {
    t.debout = t.val.debout?.v ?? l.filter(x => x.val.debout && new Date(x.id).toDateString() === new Date(t.id).toDateString()).at(-1)?.val.debout.v ?? NaN;
    t.corr = correction(t.val.debout?.v); t.corrige = t.corr !== 0; t.lu = t.pli; t.pli += t.corr;
    for (const n of VUES.slice(0, 2)) if (t.val[n]) { t.val[n].lu = t.val[n].v; t.val[n].v += t.corr; }
    t.selle = fi.selle?.v ? fi.selle.v + ((t.reg.h || 0) - (fi.selle.h || 0)) / 10 : NaN;
    t.trop = t.selle - SELLE * fi.entrejambe?.v; t.bec = fi.bec?.v ?? NaN;
  }
  return l;
}
// Mesures au mètre : celles du corps valent pour tous les vélos.
const cleMesure = (velo, k) => (MESURES[k].corps ? 'corps' : velo) + '|' + k;
async function fiche(velo) { const l = new Map((await lire('fiche')).map(x => [x.id, x])); return Object.fromEntries(Object.keys(MESURES).map(k => [k, l.get(cleMesure(velo, k))])); }
const ecrireMesure = m => bd('fiche', 'readwrite', s => s.put(m));
const nu = ({ bis, rang, corr, corrige, lu, n, videos, val, pli, sur, debout, selle, trop, bec, ...t }) => t;

/* ---------- écrans ---------- */
let ecran = 'accueil';
function va(nom, hist = true) {
  if (ecran === 'mesure' && nom !== 'mesure') arreter();
  if (nom === ecran) hist = false;
  ecran = nom; $$('main').forEach(m => m.hidden = m.id !== nom); scrollTo(0, 0);
  if (hist) nom === 'accueil' ? history.replaceState({ e: nom }, '') : history.pushState({ e: nom }, '');
  if (nom === 'accueil') accueil(); if (nom === 'test') pageTest(); if (nom === 'guides') pageGuides(); if (nom === 'guide') pageGuide();
}
// Retour du téléphone : un cran en arrière (mesure, prép. ou résultat -> test -> accueil).
const avant = () => { file = []; va({ guide: 'guides', prep: 'test', mesure: 'test', resultat: 'test' }[ecran] || 'accueil', false); };
addEventListener('popstate', avant);
$$('[data-va]').forEach(b => b.onclick = () => history.state?.e === 'accueil' ? avant() : history.back());
$('#aideBtn').onclick = () => $('#aide').showModal();

const IDEAL = 35.5;
// L'échelle du pli du genou : zones nommées, trait rouge sur l'idéal, test affiché en noir, tests d'avant en blanc.
function regle(points) {
  const X = v => 8 + (Math.max(10, Math.min(50, v)) - 10) / 40 * 344, v = points[0], ok = Number.isFinite(v);
  const z = (a, b, c) => `<rect x="${X(a)}" y="52" width="${X(b) - X(a)}" height="24" fill="${c}"/>`, ancre = x => x < 45 ? 'start' : x > 315 ? 'end' : 'middle';
  const avant = points.slice(1).filter(Number.isFinite);
  return `<svg class="regle" viewBox="0 0 360 ${avant.length ? 126 : 112}" role="img" aria-label="Pli du genou ${ok ? Math.round(v) + '°' : 'pas encore mesuré'}, idéal 33 à 38°">
  ${z(10, 28, '#f0dcb4')}${z(28, 40, '#dcebdf')}${z(33, 38, '#a9cfb4')}${z(40, 50, '#f0dcb4')}
  <g class="fort" text-anchor="middle"><text x="${X(19)}" y="93">selle trop haute</text><text x="${X(34)}" y="93">bien</text><text x="${X(45)}" y="93">trop basse</text></g>
  ${[10, 20, 30, 40, 50].map(g => `<text x="${X(g)}" y="109" text-anchor="${ancre(X(g))}">${g}°</text>`).join('')}
  <line x1="${X(IDEAL)}" x2="${X(IDEAL)}" y1="24" y2="80" stroke="#d9202e" stroke-width="5"/><text class="ideal" x="${X(IDEAL)}" y="17" text-anchor="middle">idéal 33 à 38°</text>
  ${avant.map((a, i) => `<circle cx="${X(a)}" cy="64" r="6" fill="#fff" stroke="#121418" stroke-width="2"/>`).join('')}
  ${ok ? `<path d="M${X(v)} 53l-9-13h18z" fill="#121418"/><circle cx="${X(v)}" cy="64" r="8" fill="#121418" stroke="#fff" stroke-width="2"/><text class="toi" x="${X(v) + (Math.abs(v - IDEAL) < 6 ? v > IDEAL ? 4 : -4 : 0)}" y="38" text-anchor="${Math.abs(v - IDEAL) < 6 ? v > IDEAL ? 'start' : 'end' : ancre(X(v))}">toi ${Math.round(v)}°</text>` : ''}
  ${avant.length ? `<text x="8" y="124">Rond${avant.length > 1 ? 's' : ''} blanc${avant.length > 1 ? 's' : ''} : test${avant.length > 1 ? 's' : ''} d'avant</text>` : ''}</svg>`;
}
// Ce que la hauteur de selle fait à chaque zone qui fait mal (repères du rapport du 01/12/2026).
function corps(p) {
  const f = Math.round(p), haut = f < 28, bas = f > 40;
  return [
    { n: 'Hanche', x: 'h', mal: haut, t: haut ? 'peut souffrir : selle trop haute' : 'rien à signaler côté hauteur' },
    { n: 'Côté du genou', x: 'c', mal: haut, t: haut ? 'peut tirer : jambe trop tendue' : 'rien à signaler côté hauteur' },
    { n: 'Rotule', x: 'r', mal: bas, t: bas ? 'peut souffrir : selle trop basse' : 'pas chargée par une selle basse' }
  ];
}
function jambe(p) { // ta jambe pédale en bas (noir) et la jambe idéale (rouge)
  if (!Number.isFinite(p)) return '';
  const A = { x: 96, y: 258 }, l = 116, u = 14 * Math.PI / 180;
  const pos = a => { const d = 2 * l * Math.cos(a / 2 * Math.PI / 180), h = { x: A.x - d * Math.sin(u), y: A.y - d * Math.cos(u) }, m = l * Math.sin(a / 2 * Math.PI / 180); return { h, k: { x: (A.x + h.x) / 2 + m * Math.cos(u), y: (A.y + h.y) / 2 - m * Math.sin(u) } }; };
  const a = pos(p), i = pos(IDEAL), c = corps(p), L = q => `M${q.h.x} ${q.h.y}L${q.k.x} ${q.k.y}L${A.x} ${A.y}`;
  const P = { h: a.h, c: { x: a.k.x - 7, y: a.k.y }, r: { x: a.k.x + 15, y: a.k.y - 6 } }, Y = { h: 34, r: 112, c: 178 };
  const coupe = t => { const m = t.split(' '), o = ['']; for (const w of m) (o.at(-1) + ' ' + w).length > 27 ? o.push(w) : o[o.length - 1] = (o.at(-1) + ' ' + w).trim(); return o; };
  return `<svg class="jambe" viewBox="0 0 360 300" role="img" aria-label="${c.map(z => z.n + ' : ' + z.t).join('. ')}">
  <path d="M${a.h.x - 30} ${a.h.y + 22}h58q-6 9-22 9h-14z" fill="#8b877e"/><path d="M${a.h.x + 2} ${a.h.y + 30}L74 292" stroke="#c9c4b9" stroke-width="7"/>
  <path d="M${A.x - 16} ${A.y - 2}q18 2 24 8l40 16q4 6-2 7h-44q-20-6-18-31" fill="#5d626a"/><path d="M${A.x + 14} 292h36" stroke="#121418" stroke-width="6" stroke-linecap="round"/>
  <path d="${L(a)}" fill="none" stroke="#121418" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" opacity=".88"/>
  <path d="${L(i)}" fill="none" stroke="#d9202e" stroke-width="4" stroke-dasharray="9 6" stroke-linecap="round" stroke-linejoin="round"/>
  ${c.map(z => `<path d="M${P[z.x].x} ${P[z.x].y}L168 ${Y[z.x] - 5}" stroke="#8b877e" stroke-width="1.5"/><circle cx="${P[z.x].x}" cy="${P[z.x].y}" r="${z.mal ? 11 : 7}" fill="${z.mal ? '#f0a500' : '#2e7a4d'}" stroke="#fff" stroke-width="3"/>
  ${z.mal ? `<text x="${P[z.x].x}" y="${P[z.x].y + 5}" text-anchor="middle" class="excl">!</text>` : ''}
  <text x="174" y="${Y[z.x]}" class="zone">${z.n} ${z.mal ? '⚠' : '✓'}</text>${coupe(z.t).map((t, n) => `<text x="174" y="${Y[z.x] + 18 + n * 16}">${html(t)}</text>`).join('')}`).join('')}
  <path d="M174 262h26" stroke="#121418" stroke-width="9" stroke-linecap="round"/><text x="208" y="267">ta jambe, ${nb(p, '°')}</text>
  <path d="M170 284h32" stroke="#d9202e" stroke-width="4" stroke-dasharray="9 6"/><text x="208" y="289">l'idéal, 33 à 38°</text></svg>`;
}
const manque = p => { const f = Math.round(p); return f < 33 ? `Il manque ${33 - f}° pour l'idéal.` : f > 40 ? `${f - 38}° de trop pour l'idéal.` : ''; };
const sens = v => Number.isFinite(v) ? `${nb(Math.abs(v), '°')} ${v >= 0 ? 'vers le bas' : 'vers le haut'}` : '–';
const douleurs = t => [t.genou != null && `genou ${t.genou}/10`, t.hanche != null && `hanche ${t.hanche}/10`, t.lendemain != null && `lendemain ${t.lendemain}/10`].filter(Boolean).join(', ');
// Les contrôles qui disent si on peut croire la mesure.
function controles(t) {
  const j = VUES.slice(0, 2).map(n => t.val[n]).filter(x => x?.nb > 1), l = [
    Number.isFinite(t.debout) ? [Math.abs(DEBOUT - t.debout) <= 12, `Debout, jambe tendue : ${nb(t.debout, '°')} lus, environ ${DEBOUT}° attendus.${t.corrige ? ' L\'écart est corrigé.' : ''}`] : [null, 'Debout, jambe tendue : pas encore filmé.', 'debout'],
    Number.isFinite(t.trop) ? [t.trop <= 1.5 && t.trop >= -3, `Milieu de la selle à ${t.selle.toFixed(1).replace('.', ',')} cm, soit ${Math.abs(t.trop) < .5 ? 'au repère' : `${Math.abs(t.trop).toFixed(1).replace('.', ',')} cm ${t.trop > 0 ? 'au-dessus' : 'au-dessous'} du repère`} tiré de ton entrejambe.`] : [null, 'Hauteur de selle et entrejambe : à mesurer.', Number.isFinite(t.selle) ? 'entrejambe' : 'hauteur-selle'],
    Number.isFinite(t.bec) ? [t.bec <= 25, `Bec ${nb(Math.abs(t.bec))} mm ${t.bec >= 0 ? 'plus bas' : 'plus haut'} que l'arrière : ${t.bec <= 25 ? 'on n\'y touche pas' : 'trop penché, à redresser avant de baisser'}.`] : [null, 'Inclinaison de la selle : à mesurer.', 'inclinaison'],
    j.length ? [true, `Ta marge d'erreur : ${nb(Math.max(...j.map(x => x.marge)), '°')} entre deux vidéos du même réglage.`] : [null, 'Marge d\'erreur : filme deux fois le même réglage.', 'video-cote']];
  return `<h2>Peut-on croire la mesure ?</h2><ul class="controles">${l.map(([ok, x, g]) => `<li class="${ok === null ? 'afaire' : ok ? 'ok' : 'non'}"><span>${x}</span>${g && GUIDES.some(y => y.id === g) ? `<button class="lien" data-guide="${g}">Comment faire</button>` : ''}</li>`).join('')}</ul>`;
}
document.addEventListener('click', ev => { const b = ev.target.closest('[data-guide]'); if (b) { guide = b.dataset.guide; va('guide'); } });
const pied = t => {
  const j = VUES.slice(0, 2).filter(n => t.val[n]);
  return `<ul class="jambes">${j.map(n => `<li><b>${n[0].toUpperCase() + n.slice(1)}</b> : genou ${nb(t.val[n].v, '°')}, pointe du pied ${sens(t.val[n].pied)}, ${nb(t.val[n].cadence)} tr/min</li>`).join('')}</ul>`;
};
const avis = e => e.fiable ? conseil(e.bas) : { etat: 'limite', titre: 'Mesure peu sûre', action: e.source === 'caméra' && e.ips < 15 ? 'Le téléphone suit trop lentement en direct. Filme 30 secondes avec l\'appareil photo, puis ajoute la vidéo.' : 'La jambe a été mal vue par moments. Refais une vidéo avec plus de lumière avant de toucher à la selle.' };
const avisTest = t => t.sur ? conseilTest(t.pli, t.debout, t.trop, t.bec) : { etat: 'limite', titre: 'Mesure peu sûre', action: 'Ajoute une vidéo de côté mieux éclairée avant de toucher à la selle.' };
const jour = id => new Date(id).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const memeCadre = (a, b) => a && b && Math.abs(a.l / b.l - 1) <= .06 && Math.hypot(a.x - b.x, a.y - b.y) <= .05 && Math.abs(a.r - b.r) <= .05;
const change = (t, p) => REGLAGES.map(r => ({ r, d: (t.reg[r.k] || 0) - (p?.reg[r.k] || 0) })).filter(x => x.d).map(x => `${x.r.court} ${signe(x.d, x.r.u)}`).concat(t.autre && t.autre !== p?.autre ? [t.autre] : []);
const resume = t => REGLAGES.filter(r => t.reg[r.k]).map(r => `${r.court} ${signe(t.reg[r.k], r.u)}`).concat(t.autre || []).join(', ') || 'réglage de départ';
const memeJambe = (a, b) => VUES.slice(0, 2).some(n => a.val[n] && b.val[n]);
function compare(t, p) { // sur la lecture automatique, et seulement à cadrage identique (5° d'écart possible sinon)
  if (!p) return '';
  const l = [];
  for (const n of VUES.slice(0, 2)) if (t.val[n] && p.val[n]) {
    const a = t.val[n].der, b = p.val[n].der, d = a.auto - b.auto;
    if (Number.isFinite(a.pied) && Number.isFinite(b.pied)) { const q = t.val[n].pied - p.val[n].pied; l.push(Math.abs(q) < 2 ? 'pied : même inclinaison' : `pied ${Math.abs(q).toFixed(0)}° ${q > 0 ? 'plus' : 'moins'} pointé vers le bas${q < 0 ? ', la cheville a pu prendre une partie de la baisse' : ''}`); }
    const k = t.val[n].cadence - p.val[n].cadence; if (Math.abs(k) > 8) l.push(`cadence différente (${nb(p.val[n].cadence)} puis ${nb(t.val[n].cadence)} tr/min), ce qui brouille la comparaison`);
    l.push(!memeCadre(a.cadre, b.cadre) ? `${n} : le téléphone a bougé, pas de comparaison sûre` : Math.abs(d) < Math.max(2, t.val[n].marge || 0, p.val[n].marge || 0) ? `${n} : pas de différence mesurable au genou` : `${n} : genou ${Math.abs(d).toFixed(0)}° ${d > 0 ? 'plus' : 'moins'} plié`);
  }
  const J = x => VUES.slice(0, 2).filter(n => x.val[n]);
  if (J(t).length && J(p).length && !memeJambe(t, p)) l.push(`pas la même jambe filmée (${J(p)[0]} avant, ${J(t)[0]} ici), donc pas de comparaison possible`);
  const a = t.val['derrière'], b = p.val['derrière'];
  if (a && b) l.push(Math.abs(a.v - b.v) < 1 ? 'bassin : bascule presque identique' : `bassin : bascule ${Math.abs(a.v - b.v).toFixed(0)}° ${a.v < b.v ? 'de moins' : 'de plus'}`);
  return l.length ? `<p class="doux">Par rapport au test ${p.n}, ${l.join(' ; ')}.</p>` : '';
}
const image64 = (img, b) => { img.src = URL.createObjectURL(b); img.onload = () => URL.revokeObjectURL(img.src); };
const chiffre = (n, x) => n === 'face' ? 'photo' : Number.isFinite(x) ? (n.startsWith('jambe') || n === 'debout' ? '' : '±') + nb(x, '°') : 'photo';

async function accueil() {
  $$('[data-velo]').forEach(b => b.classList.toggle('on', b.dataset.velo === reg.velo));
  const l = (await testsDe(reg.velo)).reverse(), m = l.filter(t => Number.isFinite(t.pli)), d = m[0];
  if (d) {
    const c = avisTest(d);
    $('#bilan').innerHTML = `<p class="doux">Test ${d.n}, ${html(resume(d))}</p><p class="verdict ${c.etat}">${c.titre}</p>${conclusion(d, c)}${regle(m.filter(t => memeJambe(t, d) && t.corrige === d.corrige).slice(0, 6).map(t => t.pli))}${c.pourquoi ? '' : jambe(d.pli)}`;
  } else $('#bilan').innerHTML = `<p class="verdict">Pas encore de mesure</p><p>Un test, c'est un réglage du vélo et toutes les vidéos filmées avec.</p>${regle([])}`;
  $('#titreTests').hidden = !l.length; $('#masques').hidden = !(await lire('tests')).some(t => t.masque && t.velo === reg.velo);
  // jamais chargé : le bouton passe en haut ; ensuite il descend sous la liste
  const neuf = !l.some(t => t.num != null); neuf ? $('#bilan').before($('#fichierBloc')) : $('#liste').after($('#fichierBloc'));
  const z = $('#liste'); z.innerHTML = '';
  for (const t of l) {
    const b = document.createElement('button'), ph = t.videos.find(v => !v.ecarte) ?? t.videos[0]; b.className = 'essai';
    b.innerHTML = `${ph ? '<img alt="">' : '<i class="vide"></i>'}<span><b>Test ${t.n}</b><br>${html(resume(t))}<br><small>${jour(t.id)}${douleurs(t) ? `<br>${douleurs(t)}` : ''}</small></span>
    <ul>${VUES.filter(n => t.videos.some(v => v.vue === n)).map(n => `<li>${n}<strong>${chiffre(n, t.val[n]?.v)}</strong></li>`).join('') || '<li>aucune vidéo</li>'}</ul>`;
    if (ph) image64(b.querySelector('img'), ph.image); b.onclick = () => ouvrirTest(t.id); z.append(b);
  }
}
$$('[data-velo]').forEach(b => b.onclick = () => { reg.velo = b.dataset.velo; garder(); accueil(); });
$('#nouveau').onclick = async () => {
  const l = await testsDe(reg.velo), p = l.at(-1);
  if (p && !p.videos.length) return ouvrirTest(p.id); // test encore vide : on le reprend
  const t = { id: Date.now(), velo: reg.velo, reg: { h: 0, a: 0, b: 0, c: 0, ...p?.reg }, autre: p?.autre || '', genou: null, hanche: null, note: '', photos: [] };
  await ecrireTest(t); ouvrirTest(t.id);
};

/* ---------- un test ---------- */
// La conclusion en clair : une seule chose à faire, puis pourquoi.
const ETAPE = {
  'Selle sans doute trop haute': 'Ton genou n\'est pas assez plié quand la pédale est en bas.', 'Encore un peu haute': 'Ton genou est presque assez plié.',
  'Dans la cible': 'Ton genou est bien plié.', 'Un peu basse': 'Ton genou est un peu trop plié.', 'Selle sans doute trop basse': 'Ton genou est trop plié.'
};
function conclusion(t, c) {
  return `<section class="conclusion ${c.etat}"><h2>À faire maintenant</h2><p class="geste">${c.action}</p>
  <p><b>Pourquoi :</b> ${c.pourquoi || ETAPE[c.titre] || c.titre + '.'} ${!c.pourquoi && Number.isFinite(t.pli) ? `Il est plié de <b>${nb(t.pli, '°')}</b>, il faut <b>33 à 38°</b>.` : ''}</p>
  ${!c.pourquoi && t.corrige ? `<p class="doux">L'appli lit ${nb(t.lu, '°')}. Ta vidéo debout montre qu'elle lit ${nb(Math.abs(t.corr), '°')} de ${t.corr > 0 ? 'moins' : 'trop'} : c'est corrigé.</p>` : ''}
  ${Number.isFinite(t.pli) ? '<p><button class="lien" data-guide="angle">Quel angle est mesuré ?</button></p>' : ''}</section>`;
}
// Quoi filmer, combien de temps, mains où : coché d'après les vidéos ajoutées aujourd'hui.
function tournage(t, ouvert) {
  const v = n => t.videos.filter(x => x.vue === n && !x.ecarte && memeJour(x.id, Date.now())).length, d = v('jambe droite');
  const l = [[v('debout') > 0, '5 s', 'Debout, côté droit', 'Avant de monter, entre le vélo et le téléphone. Jambe droite bien tendue, sans bouger.'],
    [null, '12 min', 'Échauffement', '10 min en facile, puis 2 min à 165 W et 90 tr/min. Garde ce rythme pour filmer.'],
    [d > 0, '30 s', 'Profil droit', 'Mains sur le haut des cocottes.'],
    [d > 1, '30 s', 'Profil droit, encore', 'Descends, remonte, ne change rien. Téléphone à la même place.'],
    [v('jambe gauche') > 0, '30 s', 'Profil gauche', 'Téléphone de l\'autre côté, même distance, même hauteur.']];
  const faits = l.filter(x => x[0]).length;
  return `<details class="tournage"${ouvert || (faits && faits < 4) ? ' open' : ''}><summary>Quoi filmer, combien de temps</summary>
  <img class="schema" loading="lazy" alt="Les 4 vidéos dans l\'ordre : debout avant de monter, deux fois le profil droit, puis le profil gauche" src="schemas/ordre-videos.svg">
  <ol>${l.map(([ok, s, n, x]) => `<li class="${ok ? 'ok' : ''}"><strong>${s}</strong><span><b>${n}</b>${ok ? '<em>Fait</em>' : ''}<br>${x}</span></li>`).join('')}</ol>
  <p><b>Mains :</b> paumes sur le haut des cocottes, coudes un peu pliés. Ni en bas du cintre, ni sur la barre du haut. Pareil sur toutes les vidéos et tous les tests.</p>
  <p><b>Téléphone :</b> à 4 m (3 m minimum), à hauteur du genou, couché en largeur, zoom ×1. On voit la tête, les mains et les deux pieds.</p>
  <p><b>Pas besoin de face.</b> De derrière, 30 s, seulement après avoir changé un réglage.</p></details>`;
}
let courant = null, soucis = [];
async function ouvrirTest(id, hist = true) { courant = id; soucis = []; va('test', hist); }
async function pageTest() {
  let t, p, tous;
  const charge = async () => { const l = tous = await testsDe(reg.velo), i = l.findIndex(x => x.id === courant); t = l[i]; p = l.slice(0, Math.max(i, 0)).findLast(x => !x.bis); };
  await charge(); if (!t) return va('accueil', false);
  $('#tTitre').textContent = `Test ${t.n}`;
  const c = Number.isFinite(t.pli) ? avisTest(t) : null;
  const films = `<h2>Vidéos</h2>${tournage(t, !t.videos.length)}<div id="tVideos"></div>
  <div class="actions"><button class="btn gros" id="ajouter">Ajouter des vidéos</button><button class="btn clair gros" id="direct">Filmer en direct</button></div>
  <p class="doux">Tu peux en choisir plusieurs d'un coup. L'appli reconnaît la jambe droite, la gauche, la vue de derrière et la vidéo debout.</p><p><button class="lien" data-guide="video-cote">Où poser le téléphone ?</button></p>`;
  const reglages = `<h2>Réglages du vélo</h2><p id="diff"></p>
  ${tous.length > 1 ? `<label class="champ">Tu as remis le réglage d'un autre test ?<select id="copier"><option value="">Non</option>${tous.filter(x => x.id !== t.id).map(x => `<option value="${x.id}">Oui, comme le test ${x.n} (${html(resume(x))})</option>`).join('')}</select></label>` : ''}
  <div id="photos"></div><button class="btn clair gros" id="ajoutPhotos">Ajouter des photos</button>
  <p class="doux">Photographie la tige de selle, le chariot ou les cales. Envoie les photos à Claude, qui remplit les réglages à ta place.</p>
  <details><summary>Corriger les réglages à la main</summary>${REGLAGES.map(r => `<div class="reglage"><span>${r.nom}<small data-sens="${r.k}"></small></span><span class="pas"><button data-r="${r.k}" data-d="-${r.pas}" aria-label="${r.nom}, ${r.moins}">−</button><output data-v="${r.k}"></output><button data-r="${r.k}" data-d="${r.pas}" aria-label="${r.nom}, ${r.plus}">+</button></span></div>`).join('')}
  <label class="champ">Autre changement (potence, cintre, selle…)<input id="autre" value="${html(t.autre)}" autocomplete="off"></label></details>`;
  $('#tCorps').innerHTML = `
  ${c ? `<p class="verdict ${c.etat}">${c.titre}</p>${conclusion(t, c)}${regle([t.pli, ...(p && memeJambe(t, p) && t.corrige === p.corrige && Number.isFinite(p.pli) ? [p.pli] : [])])}${c.pourquoi ? '' : jambe(t.pli)}<details><summary>Voir le détail des mesures</summary>${pied(t)}${controles(t)}${compare(t, p)}</details>` : ''}
  ${soucis.map(x => `<p class="alerte"><b>${html(x.nom)}</b> : ${html(x.raison)}</p>`).join('')}
  ${films + reglages}
  ${[['genou', 'Douleur aux genoux pendant ce test'], ['hanche', 'Douleur à la hanche pendant ce test'], ['lendemain', 'Genoux dans les escaliers, le lendemain matin']].map(([k, n]) => `<div class="champ">${n}<div class="notes10" data-k="${k}">${[...Array(11).keys()].map(n => `<button data-g="${n}" class="${t[k] === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>`).join('')}
  <label class="champ">Ce que tu as ressenti<textarea id="note">${html(t.note)}</textarea></label>
  <button class="btn clair gros" id="partager">Partager ce test</button><p><button class="lien" id="masquer">Masquer ce test</button></p>`;
  const z = $('#tVideos');
  if (!t.videos.length) z.innerHTML = '<p>Aucune vidéo pour ce réglage.</p>';
  for (const n of VUES) for (const e of t.videos.filter(v => v.vue === n)) {
    const b = document.createElement('button'); b.className = 'essai video' + (e.ecarte ? ' ecarte' : '');
    b.innerHTML = `<img alt=""><span><b>${n[0].toUpperCase() + n.slice(1)}</b><br><small>${e.ecarte ? 'non comptée' : !memeJour(e.id, t.videos.filter(v => v.vue === n && !v.ecarte).at(-1)?.id) ? `filmée le ${jour(e.id)}, plus comptée` : n === 'debout' ? 'angle lu jambe tendue' : n.startsWith('jambe') ? (e.fiable ? t.corrige ? `pli du genou, corrigé (lu : ${nb(e.bas, '°')})` : 'pli du genou, pédale en bas' : 'mesure peu sûre') : Number.isFinite(e.bassin) ? 'bascule du bassin' : 'image gardée, pas de mesure'}</small></span><strong>${chiffre(n, n.startsWith('jambe') ? e.bas + (memeJour(e.id, t.videos.filter(v => v.vue === n && !v.ecarte).at(-1)?.id) ? t.corr : 0) : n === 'debout' ? e.bas : e.bassin)}</strong>`;
    image64(b.querySelector('img'), e.image); b.onclick = () => resultat(e); z.append(b);
  }
  for (const b of t.photos || []) { const i = document.createElement('img'); i.alt = 'Photo du réglage'; image64(i, b); i.onclick = () => i.classList.toggle('grande'); $('#photos').append(i); }
  const maj = () => {
    for (const r of REGLAGES) { const v = t.reg[r.k] || 0; $(`[data-v="${r.k}"]`).textContent = signe(v, r.u); $(`[data-sens="${r.k}"]`).textContent = v > 0 ? r.plus : v < 0 ? r.moins : 'départ'; }
    const d = change(t, p); $('#diff').textContent = `Par rapport au départ : ${resume(t)}.` + (!p ? '' : d.length ? ` Changé depuis le test ${p.n} : ${d.join(', ')}.` : ` Comme le test ${p.n}.`);
  };
  maj(); const sauve = () => ecrireTest(nu(t));
  $$('[data-r]').forEach(b => b.onclick = () => { t.reg[b.dataset.r] = (t.reg[b.dataset.r] || 0) + +b.dataset.d; sauve(); maj(); });
  $('#autre').oninput = ev => { t.autre = ev.target.value.trim(); sauve(); maj(); };
  $('#note').oninput = ev => { t.note = ev.target.value; sauve(); };
  $$('[data-g]').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.k, v = +b.dataset.g; t[k] = t[k] === v ? null : v; sauve(); [...b.parentNode.children].forEach(x => x.classList.toggle('on', +x.dataset.g === t[k])); });
  $('#ajoutPhotos').onclick = () => { $('#fichierPhotos').onchange = ajoutPhotos; $('#fichierPhotos').click(); };
  const ajoutPhotos = async ev => { const l = [...ev.target.files]; ev.target.value = ''; t.photos = [...(t.photos || [])]; for (const f of l) { try { t.photos.push(await reduire(f)); } catch { soucis.push({ nom: f.name, raison: 'Je n\'arrive pas à lire cette photo.' }); } } await sauve(); pageTest(); };
  if ($('#copier')) $('#copier').onchange = async ev => { const x = tous.find(x => x.id === +ev.target.value); if (!x) return; t.reg = { ...x.reg }; t.autre = x.autre; await sauve(); pageTest(); };
  $('#masquer').onclick = async () => { t.masque = true; await sauve(); va('accueil', false); history.replaceState({ e: 'accueil' }, ''); };
  $('#ajouter').onclick = () => $('#fichier').click();
  $('#direct').onclick = () => { majPrep(); va('prep'); charger().catch(() => {}); };
  $('#partager').onclick = () => partager(t, p);
}
async function reduire(f) { // photo ramenée à 1400 px
  const m = await createImageBitmap(f), z = Math.min(1, 1400 / Math.max(m.width, m.height)), k = new OffscreenCanvas(Math.round(m.width * z), Math.round(m.height * z));
  k.getContext('2d').drawImage(m, 0, 0, k.width, k.height); return k.convertToBlob({ type: 'image/jpeg', quality: .82 });
}
/* ---------- fichier complet (tests, photos, mesures) : rempli par Claude, ou sauvegarde ---------- */
const enTexte = b => new Promise((ok, non) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = non; r.readAsDataURL(b); });
const enImage = async u => { if (!/^data:image\/jpeg;base64,/.test(u)) throw Error('image'); return (await fetch(u)).blob(); };
async function sauvegarde() {
  await pret; const o = { position: 1, tests: [], essais: [], fiche: [] };
  for (const m of await lire('fiche')) o.fiche.push({ ...m, photos: await Promise.all((m.photos || []).map(enTexte)) });
  for (const t of await lire('tests')) o.tests.push({ ...t, photos: await Promise.all((t.photos || []).map(enTexte)) });
  for (const e of await lire('essais')) o.essais.push({ ...e, film: null, image: await enTexte(e.image) });
  return new File([JSON.stringify(o)], `position-velo_${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
}
async function charge(o) {
  if (o.position !== 1 || !Array.isArray(o.tests) || !Array.isArray(o.essais)) throw Error('format');
  const T = [], E = [], F = []; for (const m of o.fiche || []) F.push({ ...m, photos: await Promise.all((m.photos || []).map(enImage)) }); // tout lire avant d'écrire : un fichier abîmé ne change rien
  const la = new Map((await lire('tests')).map(t => [t.id, t])), le = new Map((await lire('essais')).map(e => [e.id, e]));
  // Un test créé sur le téléphone, puis rempli par Claude : même numéro, même jour = le même test.
  const num = await testsDe(o.tests[0]?.velo), vrai = new Map(); for (const t of o.tests) { const x = !la.has(t.id) && num.some(x => x.num != null) && num.find(x => x.num == null && x.rang === t.num && (x.videos.length || x.photos?.length) && memeJour(x.id, t.id)); if (x) { vrai.set(t.id, x.id); t.id = x.id; } }
  for (const e of o.essais) e.test = vrai.get(e.test) ?? e.test;
  for (const t of o.tests) { const a = la.get(t.id), miennes = a?.photos?.slice(a.parClaude ?? (a.num != null ? t.photos.length : 0)) || []; T.push({ ...t, parClaude: t.photos.length, photos: [...await Promise.all(t.photos.map(enImage)), ...miennes], genou: a?.genou ?? t.genou ?? null, hanche: a?.hanche ?? t.hanche ?? null, lendemain: a?.lendemain ?? t.lendemain ?? null, note: a?.note || t.note || '', masque: a?.masque }); }
  for (const e of o.essais) if (!le.has(e.id)) E.push({ ...e, image: await enImage(e.image) }); // une vidéo déjà là garde tes corrections
  for (const t of T) await ecrireTest(t); for (const e of E) await ecrire(e); const lf = new Map((await lire('fiche')).map(m => [m.id, m])); for (const m of F) if (!(lf.get(m.id)?.date > m.date)) await ecrireMesure(m); // ta mesure plus récente gagne
  reg.velo = T.at(-1)?.velo || reg.velo; garder(); return T.length;
}
$('#charger').onclick = () => $('#fichierClaude').click();
$('#fichierClaude').onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; const m = $('#msgFichier');
  try { const n = await charge(JSON.parse(await f.text())); await accueil(); m.textContent = `${n} test${n > 1 ? 's' : ''} chargé${n > 1 ? 's' : ''}.`; } catch (e) { console.error(e); m.textContent = 'Ce fichier n\'est pas le bon. Choisis « Pour l\'appli Position vélo.json » dans ton Drive.'; }
};
$('#sauver').onclick = async () => { const f = await sauvegarde(), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); $('#msgFichier').textContent = 'Sauvegarde enregistrée dans Téléchargements.'; };
$('#masques').onclick = async () => { for (const t of await lire('tests')) if (t.masque && t.velo === reg.velo) { t.masque = false; await ecrireTest(t); } accueil(); };
async function partager(t, p) {
  const ligne = e => `- ${e.vue}${e.ecarte ? ' (non comptée)' : ''} : ` + (e.vue.startsWith('jambe') ? `pli en bas ${e.bas.toFixed(1)}° (lecture auto ${e.auto.toFixed(1)}°, écart ${e.dispersion.toFixed(1)}°, ${e.tours} tours${e.fiable ? '' : ', peu sûr'}), en haut ${nb(e.haut, '°')}, buste ${nb(e.dos, '°')}, coude ${nb(e.coude, '°')}, pointe du pied ${sens(e.pied)}, cheville ${nb(e.cheville, '°')}, ${nb(e.cadence)} tr/min` : e.vue === 'debout' ? `${e.bas.toFixed(1)}° lus jambe tendue` : Number.isFinite(e.bassin) ? `bascule du bassin ±${e.bassin.toFixed(1)}°` : 'image seule');
  const bloc = x => `Test ${x.n} (${x.velo}, ${jour(x.id)}) : ${resume(x)}${douleurs(x) ? `, douleur ${douleurs(x)}` : ''}\n${x.videos.map(ligne).join('\n')}${x.note ? `\nRessenti : ${x.note}` : ''}`;
  const texte = bloc(t) + (p ? `\n\nAvant :\n${bloc(p)}` : ''), fs = [];
  for (const e of t.videos.filter(v => !v.ecarte)) { const c = document.createElement('canvas'); await dessiner(c, e); fs.push(new File([await new Promise(r => c.toBlob(r, 'image/jpeg', .9))], `test-${t.n}-${e.vue.replace(' ', '-').normalize('NFD').replace(/[^a-z-]/g, '')}-${fs.length + 1}.jpg`, { type: 'image/jpeg' })); }
  for (const [i, b] of (t.photos || []).entries()) fs.push(new File([b], `test-${t.n}-reglage-${i + 1}.jpg`, { type: 'image/jpeg' }));
  for (const e of t.videos.filter(v => v.film && !v.ecarte)) fs.push(new File([e.film], nomFilm(e), { type: e.film.type }));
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
const COTES = { gauche: { h: 23, k: 25, a: 27, tl: 29, or: 31, e: 11, c: 13, p: 15 }, droite: { h: 24, k: 26, a: 28, tl: 30, or: 32, e: 12, c: 14, p: 16 } };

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
    if (s.flux) filmer(s);
    s.veille = await navigator.wakeLock?.request('screen').catch(() => null);
    v.playbackRate = 1; await v.play(); if (fichier) v.playbackRate = .5;
    v.onended = () => { if (S === s) s.phase === 'mesure' && (s.images.length > 20 || s.pentes.length > 30) ? finir() : assezDebout(s) ? finirDebout() : rater('Vidéo trop courte, ou tu n\'es pas visible de la tête aux pieds.'); };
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
// Direct : la vidéo est gardée avec la mesure, pour la revoir, l'enregistrer ou la partager.
function filmer(s) {
  const type = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t)); if (!type) return;
  try { s.film = new MediaRecorder(s.flux, { mimeType: type, videoBitsPerSecond: 6e6 }); } catch { return; }
  s.bouts = []; s.film.ondataavailable = e => e.data.size && s.bouts.push(e.data); s.film.start(1000);
}
const film = s => !s.film || s.film.state === 'inactive' ? null : new Promise(ok => { s.film.onstop = () => ok(new Blob(s.bouts, { type: s.film.mimeType.split(';')[0] })); s.film.stop(); });
const nomFilm = e => `position_${new Date(e.id).toLocaleString('sv').replace(/[: ]/g, '-')}_${e.vue.replace(' ', '-').normalize('NFD').replace(/[^a-z-]/g, '')}.${e.film.type.includes('mp4') ? 'mp4' : 'webm'}`;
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

// Debout, jambe tendue et immobile : sert à savoir si l'appli lit juste. Reconnu seulement dans une vidéo importée.
function debout(s, t, k) {
  const v = s.vues.filter(x => t - x.t < 1200).map(x => x[k]).filter(x => x?.h && x.k && x.a); if (v.length < 8 || t - s.vues[0].t < 1000) return;
  const j = v.at(-1), jb = Math.hypot(j.k.x - j.a.x, j.k.y - j.a.y), bouge = f => Math.max(...v.map(f)) - Math.min(...v.map(f));
  if (bouge(x => x.a.y) > jb * .08 || bouge(x => x.a.x) > jb * .08 || bouge(x => x.h.y) > jb * .12) return;
  if (Math.abs(j.a.x - j.h.x) > (j.a.y - j.h.y) * .16 || pli(j.h, j.k, j.a) > 30) return;
  (s.debout ??= []).push({ t, o: { ...j, cote: k }, f: pli(j.h, j.k, j.a) });
  if (!s.photoDebout || s.debout.length % 10 === 0) { s.photoDebout ??= new OffscreenCanvas(s.brut.width, s.brut.height); s.photoDebout.getContext('2d').drawImage(s.brut, 0, 0); s.pointsDebout = j; }
}
const assezDebout = s => s.fichier && s.debout?.length >= 15 && s.debout.at(-1).t - s.debout[0].t > 800;
async function finirDebout() {
  const s = S; s.phase = 'fini'; const b = mediane(s.debout.map(x => x.f)), P = s.pointsDebout, pts = { h: P.h, k: P.k, a: P.a }, d = s.debout.map(x => x.f);
  const ecart = Math.sqrt(d.reduce((a, x) => a + (x - b) ** 2, 0) / d.length);
  const e = { id: Date.now(), test: courant, velo: reg.velo, vue: 'debout', auto: b, bas: b, dispersion: ecart, tours: 0, fiable: ecart <= 4, points: pts, origine: pts, image: await s.photoDebout.convertToBlob({ type: 'image/jpeg', quality: .85 }), source: 'vidéo' };
  if (S !== s) return; await ecrire(e); arreter(); suite();
}
const DUREE = +new URLSearchParams(location.search).get('duree') || 24000; // ?duree= sert aux tests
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
    if (s.fichier) debout(s, t, pres);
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
  e.film = await film(s); if (S !== s) return; await ecrire(e);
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
    dispersion: r.dispersion, tours: r.tours, haut: r.haut, cadence: r.cadence, dos: r.dos, coude: r.coude, pied: r.pied, cheville: r.cheville, chevilleHaut: r.chevilleHaut, cuisse: r.cuisse, hanche: r.hanche, ips: r.ips, fiable: r.fiable,
    cadre: { x: med(i => i[jeu].h?.x) / ch.k.width, y: med(i => i[jeu].h?.y) / ch.k.height, l: med(i => i[jeu].k && i[jeu].a && Math.hypot(i[jeu].k.x - i[jeu].a.x, i[jeu].k.y - i[jeu].a.y)) / ch.k.height, r: ch.k.width / ch.k.height },
    points: { h: j.h, k: j.k, a: j.a }, origine: { h: j.h, k: j.k, a: j.a }, image: await ch.k.convertToBlob({ type: 'image/jpeg', quality: .85 }), source: s.fichier ? 'vidéo' : 'caméra', film: await film(s)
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
  const tests = await testsDe(e.velo), t = tests.find(x => x.id === e.test), deb = e.vue === 'debout', cote = e.vue.startsWith('jambe'), c = cote ? avis({ ...e, bas: e.bas + t.corr }) : null, bas = cote ? e.bas + t.corr : e.bas;
  $('#rTitre').textContent = `Test ${t.n}, ${e.vue}`;
  $('#res').innerHTML = (cote ? `<p class="grand">${nb(bas, '°')}</p><p class="doux">Pli du genou, pédale en bas${e.bas !== e.auto ? ', points corrigés à la main' : ''}${t.corr ? `. Lu : ${nb(e.bas, '°')}, corrigé d'après la vidéo debout` : ''}</p>${regle([bas])}<p class="verdict ${c.etat}">${c.titre}</p><p>${manque(bas)} ${c.action}</p>`
    : deb ? `<p class="grand">${nb(e.bas, '°')}</p><p>${Math.abs(DEBOUT - e.bas) < 6 ? `C'est normal : une jambe bien tendue se lit à environ ${DEBOUT}°. Tu peux te fier aux vidéos du jour.` : e.bas < DEBOUT ? `L'appli lit environ ${nb(DEBOUT - e.bas, '°')} de moins que d'habitude. ${t.corr ? 'Les vidéos du test sont corrigées d\'autant.' : 'Vérifie que les points tombent sur tes gommettes.'}` : `L'appli lit environ ${nb(e.bas - DEBOUT, '°')} de plus que d'habitude. Ta jambe était-elle bien tendue ?`}</p>`
    : Number.isFinite(e.bassin) ? `<p class="grand">±${nb(e.bassin, '°')}</p><p>Le haut du cuissard penche d'environ ${nb(e.bassin, '°')} de chaque côté quand tu pédales. C'est normal entre 1 et 3° de chaque côté. Compare surtout tes tests entre eux.</p>`
    : `<p class="verdict">Image gardée</p><p>${e.vue === 'face' ? 'L\'appli ne mesure rien de face. Partage le test pour faire regarder l\'image.' : 'Je n\'ai pas vu la ceinture du cuissard. Filme-toi le bas du dos visible, maillot remonté.'}</p>`) + `
  <canvas id="photo"></canvas>
  ${cote || deb ? '<div class="ligne"><button class="btn clair" id="corriger">Corriger les points</button><button class="btn clair" id="annuler" hidden>Remettre d\'origine</button></div>' : ''}
  ${cote ? `<table><tr><td>Pli du genou, pédale en haut</td><td>${nb(e.haut, '°')}</td></tr><tr><td>Cuisse par rapport à la verticale, pédale en bas (repère 24 à 30°)</td><td>${nb(e.cuisse, '°')}</td></tr><tr><td>Angle cuisse-buste, pédale en haut</td><td>${nb(e.hanche, '°')}</td></tr><tr><td>Buste par rapport au sol</td><td>${nb(e.dos, '°')}</td></tr><tr><td>Pli du coude</td><td>${nb(e.coude, '°')}</td></tr>
  <tr><td>Pointe du pied, pédale en bas</td><td>${sens(e.pied)}</td></tr><tr><td>Angle de la cheville, pédale en bas</td><td>${nb(e.cheville, '°')}</td></tr>
  <tr><td>Angle de la cheville, pédale en haut</td><td>${nb(e.chevilleHaut, '°')}</td></tr>
  <tr><td>Cadence</td><td>${nb(e.cadence)} tr/min</td></tr><tr><td>Tours mesurés</td><td>${e.tours} (écart ${e.dispersion.toFixed(1).replace('.', ',')}°)</td></tr></table>` : ''}
  <label class="champ">Cette vidéo appartient au<select id="ranger">${tests.map(x => `<option value="${x.id}"${x.id === e.test ? ' selected' : ''}>Test ${x.n} (${html(resume(x))})</option>`).join('')}</select></label>
  ${e.film ? '<video id="film" controls playsinline></video><button class="btn clair gros" id="garderFilm">Enregistrer la vidéo sur le téléphone</button>' : ''}
  <button class="btn clair gros" id="ecarter">${e.ecarte ? 'Compter cette vidéo' : 'Ne pas compter cette vidéo'}</button>`;
  if (e.film) { const u = URL.createObjectURL(e.film); $('#film').src = u; $('#garderFilm').onclick = () => { const a = document.createElement('a'); a.href = u; a.download = nomFilm(e); a.click(); $('#garderFilm').textContent = 'Enregistrée dans Téléchargements'; }; }
  const cv = $('#photo'), peindre = await dessiner(cv, e);
  $('#ranger').onchange = async ev => { e.test = courant = +ev.target.value; await ecrire(e); resultat(e, true); };
  $('#ecarter').onclick = async () => { e.ecarte = !e.ecarte; await ecrire(e); $('#ecarter').textContent = e.ecarte ? 'Compter cette vidéo' : 'Ne pas compter cette vidéo'; };
  if (!cote && !deb) return;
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

/* ---------- guides et mesures au mètre ---------- */
let guide = null;
async function pageGuides() {
  const f = await fiche(reg.velo), z = $('#gListe'); z.innerHTML = '';
  for (const g of GUIDES) {
    const b = document.createElement('button'), m = g.mesures || [], fait = m.filter(k => Number.isFinite(f[k]?.v) || f[k]?.photos?.length); b.className = 'essai guide' + (m.length && fait.length === m.length ? ' fait' : ''); b.dataset.guide = g.id;
    b.innerHTML = `<img alt="" src="schemas/${g.schema}.svg"><span><b>${html(g.titre)}</b>${m.length && fait.length === m.length ? '<em>Fait</em>' : ''}<br><small>${m.length ? fait.length ? m.map(k => Number.isFinite(f[k]?.v) ? `${MESURES[k].nom} : ${String(f[k].v).replace('.', ',')} ${MESURES[k].u || 'cm'}${f[k].env ? ' environ' : ''}` : f[k]?.photos?.length ? `${MESURES[k].nom} : photo ajoutée` : '').filter(Boolean).join('<br>') : 'à mesurer' : html(g.court || '')}</small></span>`;
    z.append(b);
  }
}
async function pageGuide() {
  const g = GUIDES.find(x => x.id === guide); if (!g) return va('guides', false); const f = await fiche(reg.velo), derT = (await testsDe(reg.velo)).at(-1);
  $('#gTitre').textContent = g.titre;
  $('#gCorps').innerHTML = `<p>${html(g.pourquoi)}</p><img class="schema" alt="${html(g.alt || g.titre)}" src="schemas/${g.schema}.svg">${g.materiel ? `<p><b>Il te faut :</b> ${html(g.materiel)}</p>` : ''}
  <ol class="consignes">${g.etapes.map(x => `<li>${html(x)}</li>`).join('')}</ol>${g.voir ? `<p class="note bon"><b>C'est bon si :</b> ${html(g.voir)}</p>` : ''}${g.erreur ? `<p class="note"><b>L'erreur à éviter :</b> ${html(g.erreur)}</p>` : ''}
  ${(g.mesures || []).map(k => `<div class="champ"><label for="m-${k}">${MESURES[k].nom}, en ${MESURES[k].u || 'cm'}</label><input id="m-${k}" data-m="${k}" type="text" inputmode="decimal" autocomplete="off" value="${Number.isFinite(f[k]?.v) ? String(f[k].v).replace('.', ',') : ''}"><p class="doux" id="e-${k}">${f[k]?.env ? 'Chiffre approximatif, à remesurer.' : ''}</p>
  <div class="photos" data-p="${k}"></div><button class="btn clair gros" data-mp="${k}">${html(g.photo ? 'Ajouter la photo' : 'Ajouter une photo du mètre')}</button></div>`).join('')}
  ${g.mesures?.length ? `<p class="doux">${g.photo ? html(g.photo) + ' ' : ''}Chiffre ou photo, au choix. Avec une photo, Claude lit le mètre à ta place : envoie-la dans la discussion.</p>` : ''}`;
  const garde = async (k, d) => { const a = f[k] || { id: cleMesure(reg.velo, k), photos: [] }; f[k] = { ...a, ...d, date: Date.now() }; if (k === 'selle' && 'v' in d) f[k].h = derT?.reg.h ?? a.h ?? 0; await ecrireMesure(f[k]); };
  const voir = k => { const z = $(`[data-p="${k}"]`); z.innerHTML = ''; for (const b of f[k]?.photos || []) { const i = document.createElement('img'); i.alt = 'Photo de la mesure'; image64(i, b); i.onclick = () => i.classList.toggle('grande'); z.append(i); } };
  (g.mesures || []).forEach(voir);
  $$('[data-m]').forEach(i => i.onchange = async () => {
    const k = i.dataset.m, M = MESURES[k], v = parseFloat(i.value.replace(',', '.')), e = $('#e-' + k);
    if (i.value.trim() && !(v >= M.min && v <= M.max)) { e.textContent = `Entre ${M.min} et ${M.max} ${M.u || 'cm'}. Rien n'est enregistré.`; return; }
    await garde(k, { v: i.value.trim() ? v : null, env: false }); e.textContent = 'Enregistré.';
  });
  $$('[data-mp]').forEach(b => b.onclick = () => { const k = b.dataset.mp, q = $('#fichierPhotos'); q.onchange = async ev => { const l = [...ev.target.files]; ev.target.value = ''; const p = [...(f[k]?.photos || [])]; for (const x of l) try { p.push(await reduire(x)); } catch { $('#e-' + k).textContent = 'Je n\'arrive pas à lire cette photo.'; } await garde(k, { photos: p }); voir(k); }; q.click(); });
}
$('#guidesBtn').onclick = () => va('guides');

// Lien préparé par Claude : …/position/#mesures=Graxx;<date>;<hauteur du réglage>;selle:83~,bec:25~ (~ = approximatif).
// Ce qui suit # reste sur le téléphone. Le lien peut être rouvert sans risque : la mesure la plus récente gagne.
async function mesuresDuLien() {
  let c = ''; try { c = decodeURIComponent(location.hash); if (c.startsWith('#m=')) c = '#mesures=' + atob(c.slice(3).replaceAll('-', '+').replaceAll('_', '/')); } catch { /* lien abîmé */ }
  if (!/^#m(esures)?=/.test(location.hash)) return 0;
  const m = /^#mesures=([^;]+);(\d+);(-?\d+);(.+)$/.exec(c); if (!m) return -1;
  await pret; const [, velo, date, h, l] = m, deja = new Map((await lire('fiche')).map(x => [x.id, x])); let n = 0;
  for (const c of l.split(',')) {
    const [k, x] = c.split(':'), M = Object.hasOwn(MESURES, k) && MESURES[k], v = parseFloat(x); if (!M || !(v >= M.min && v <= M.max)) continue;
    const id = cleMesure(velo, k), a = deja.get(id); n++;
    if (!(a?.date > +date)) await ecrireMesure({ id, photos: a?.photos || [], v, env: x.endsWith('~'), h: +h, date: +date });
  }
  if (!n) return -1; reg.velo = velo; garder(); return n;
}
// Mise à jour automatique : Claude dépose tout dans un script privé, l'appli va le chercher à l'ouverture.
const SCRIPT = 'https://script.google.com/macros/s/AKfycbzhRL6cc1sbWTxih6T7jtjuVvQCNUI7ojwx4BGbfpdsXaza4yroXXinxQvVksqci_kn/exec', IMAGES = 'images-position';
async function appel(fn, d = {}) {
  const r = await (await fetch(SCRIPT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ k: localStorage['position.cle'], fn, ...d }), redirect: 'follow' })).json();
  if (r.erreur) throw Error(r.erreur); return r;
}
async function miseAJour() {
  const c = /^#k=([0-9a-f]{64})$/.exec(location.hash); if (c) { localStorage['position.cle'] = c[1]; localStorage.removeItem('position.recu'); history.replaceState(history.state, '', location.pathname); }
  if (!SCRIPT || !localStorage['position.cle']) return; const z = $('#maj');
  try {
    const { index } = await appel('liste'), recu = localStorage['position.recu']; if (!index.base || String(index.base.d) === recu) { z.textContent = 'À jour.'; return; }
    z.textContent = 'Claude a ajouté des choses, je les récupère…';
    const o = JSON.parse((await appel('lire', { noms: ['base'] })).docs.base), K = await caches.open(IMAGES), im = {};
    for (const n of new Set([...o.tests.flatMap(t => t.photos), ...o.essais.map(e => e.image), ...(o.fiche || []).flatMap(m => m.photos || [])])) {
      const a = './' + n + '?' + index[n]?.d, h = await K.match(a); im[n] = h ? await h.text() : (await appel('lire', { noms: [n] })).docs[n]; if (!h && im[n]) await K.put(a, new Response(im[n]));
    }
    for (const t of o.tests) t.photos = t.photos.map(n => im[n]).filter(Boolean); for (const m of o.fiche || []) m.photos = (m.photos || []).map(n => im[n]).filter(Boolean);
    o.essais = o.essais.filter(e => im[e.image]).map(e => ({ ...e, image: im[e.image] }));
    await charge(o); localStorage['position.recu'] = index.base.d; z.textContent = 'Mis à jour par Claude à l\'instant.';
    if (ecran === 'accueil') await accueil(); if (ecran === 'guides') await pageGuides();
  } catch (e) { console.error(e); z.textContent = navigator.onLine ? `Mise à jour impossible : ${e.message}` : 'Pas de réseau : je mettrai à jour à la prochaine ouverture.'; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ['accueil', 'guides'].includes(ecran)) miseAJour(); });
async function demarrer() {
  history.replaceState({ e: 'accueil' }, ''); let n = 0; try { n = await mesuresDuLien(); } catch (e) { console.error(e); n = -1; }
  await accueil(); if (n) { $('#gMsg').textContent = n > 0 ? `${n} mesures enregistrées dans l'appli.` : 'Je n\'arrive pas à lire ce lien. Tape les chiffres dans les guides.'; va('guides'); }
  miseAJour();
}
addEventListener('hashchange', demarrer); demarrer();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
