'use strict';
// Adresse du script « Idées famille Vauxrenard ». La clé n'est jamais dans ce dépôt.
const EXEC = 'https://script.google.com/macros/s/AKfycbzD3yzzHcnRlDcb0ocdv-G7qMtbCUWF00R6V3eoqjRMOcWwMNDnhyyONpIRn3mxZHx9/exec';
const $ = id => document.getElementById(id);
const lis = k => { try { return localStorage.getItem('idees.' + k) || ''; } catch { return ''; } };
const garde = (k, v) => { try { v ? localStorage.setItem('idees.' + k, v) : localStorage.removeItem('idees.' + k); } catch {} };
const alea = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
const cleDe = s => (String(s).match(/k=([0-9a-f]+)/i) || [, String(s).trim()])[1];

let cle = lis('cle'), prenom = lis('prenom'), appareil = lis('appareil'), idees = null, envoi = null, occupe = false;
if (!appareil) garde('appareil', appareil = alea());
if (/[#&]k=/.test(location.hash)) garde('cle', cle = cleDe(location.hash));

const IOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALLEE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
// L'icône d'un iPhone ne partage pas la mémoire de Safari : sans manifeste, elle garde l'adresse affichée, clé comprise.
if (IOS) {
  document.querySelector('link[rel=manifest]').remove();
  if (cle && !location.hash) history.replaceState(null, '', '#k=' + cle);
}
let invitation = null, aideIcone = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitation = e; });

async function appel(api, plus = {}) {
  const r = await fetch(EXEC, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ k: cle, api, prenom, appareil, ...plus })
  });
  const d = await r.json();
  if (d.erreur) throw Object.assign(new Error(d.erreur), { connu: true });
  return d.idees;
}
function info(t) { $('info').textContent = t; $('info').hidden = !t; }
function echec(e) {
  if (e.message === 'Clé refusée.') {
    garde('cle', cle = '');
    if (location.hash) history.replaceState(null, '', location.pathname);
    ecran();
    return info('Cette clé ne marche pas. Recolle le lien reçu dans le groupe.');
  }
  info(e.connu ? e.message : 'Pas de réseau. Ton texte est gardé, réessaie dans un instant.');
}

function ecran() {
  const pret = !!(cle && prenom);
  $('debut').hidden = pret;
  $('fil').hidden = $('ecrire').hidden = $('qui').hidden = !pret;
  $('lCle').hidden = $('aCle').hidden = !!cle;
  $('cle').required = !cle;
  $('prenom').value = prenom;
  $('qui').textContent = prenom;
  if (pret) { dessiner(); charger(); }
}

const el = (balise, classe, texte) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  if (texte != null) n.textContent = texte;
  return n;
};
function icone() {
  if (aideIcone) {
    const l = el('ol');
    const etapes = IOS
      ? ['Ouvre cette page dans Safari.', 'Touche le bouton Partager (le carré avec une flèche vers le haut). S\'il n\'est pas visible, touche d\'abord les trois points.', 'Choisis «\u00a0Sur l\'écran d\'accueil\u00a0», puis «\u00a0Ajouter\u00a0».']
      : ['Ouvre cette page dans Chrome.', 'Touche les trois points, en haut à droite.', 'Choisis « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».'];
    l.append(...etapes.map(t => el('li', '', t)));
    return [l];
  }
  const b = el('button', '', 'Mettre l\'icône sur mon téléphone');
  b.type = 'button';
  b.onclick = () => {
    if (invitation) { invitation.prompt(); invitation = null; }
    else { aideIcone = true; dessiner(); }
  };
  return [b];
}
function dessiner(enBas) {
  const fil = $('fil'), haut = fil.scrollTop;
  const inv = el('div', 'invite');
  inv.append(el('h2', '', `Une idée, ${prenom} ?`), el('p', '', 'Pour la maison, le jardin, les séjours ou l\'appli. Écris-la, ou dicte-la.'));
  if (!INSTALLEE) inv.append(...icone());
  fil.replaceChildren(inv);
  if (!idees) fil.append(el('p', 'aide', 'Chargement des idées…'));
  else if (!idees.length && !envoi) fil.append(el('p', 'aide', 'Aucune idée pour le moment. La première sera la tienne.'));
  let jour = '';
  for (const i of [...(idees || []), ...(envoi ? [envoi] : [])]) {
    const d = new Date(i.date), j = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (j !== jour) fil.append(el('p', 'jour', jour = j));
    const b = el('article', 'idee' + (i.moi ? ' moi' : ''));
    b.append(el('p', 'nom', i.moi ? 'Toi' : i.prenom), el('div', 'bulle', i.texte));
    if (i.reponse) b.append(el('p', 'reponse', i.reponse));
    const p = el('div', 'pied');
    if (i === envoi) p.append(el('span', '', 'Envoi…'));
    else {
      if (i.statut && i.statut !== 'Nouvelle') p.append(el('span', 'statut', i.statut));
      if (i.soutiens.length) p.append(el('span', '', 'Pour : ' + i.soutiens.join(', ')));
      const a = el('button', '', i.moi ? 'Retirer' : i.soutiens.includes(prenom) ? 'Je ne suis plus pour' : 'Je suis pour');
      a.type = 'button';
      a.onclick = () => agir(a, i.moi ? 'retirer' : 'soutenir', i);
      p.append(a);
    }
    b.append(p);
    fil.append(b);
  }
  fil.scrollTop = enBas ? fil.scrollHeight : haut;
}

async function charger() {
  if (occupe || !cle || !prenom) return;
  const premier = !idees;
  occupe = true;
  try {
    const n = await appel('lire');
    if (JSON.stringify(n) !== JSON.stringify(idees)) { idees = n; dessiner(premier); }
    info('');
  } catch (e) { echec(e); }
  occupe = false;
}
async function agir(bouton, api, i) {
  if (occupe) return;
  if (api === 'retirer' && bouton.textContent === 'Retirer') { bouton.textContent = 'Confirmer le retrait'; return; }
  occupe = true;
  bouton.textContent = 'Envoi…';
  try { idees = await appel(api, { id: i.id }); info(''); } catch (e) { echec(e); }
  occupe = false;
  dessiner();
}

// Le même identifiant ressert si l'envoi échoue : le tableau ne crée jamais de doublon.
let idEnvoi = alea();
$('ecrire').onsubmit = async ev => {
  ev.preventDefault();
  const texte = $('texte').value.trim();
  if (!texte || envoi) return;
  arreter();
  envoi = { texte, prenom, moi: true, date: Date.now(), soutiens: [] };
  $('texte').value = ''; ajuster(); dessiner(true);
  try {
    idees = await appel('ajouter', { id: idEnvoi, texte });
    idEnvoi = alea(); garde('brouillon', ''); info('');
  } catch (e) { $('texte').value = $('texte').value ? texte + '\n' + $('texte').value : texte; garde('brouillon', $('texte').value); echec(e); }
  envoi = null; ajuster(); dessiner(true);
};
function ajuster() {
  const t = $('texte');
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 3 + 'px';
  $('envoyer').disabled = !t.value.trim() || !!envoi;
}
$('texte').oninput = () => { garde('brouillon', $('texte').value); ajuster(); };

// Dictée : le téléphone transforme la voix en texte, aucun son n'est gardé.
const Dictee = window.SpeechRecognition || window.webkitSpeechRecognition;
let ecoute = null;
if (!Dictee) { $('micro').hidden = true; $('ecrire').classList.add('sansmicro'); }
function boutonMicro(actif) {
  $('micro').setAttribute('aria-pressed', actif);
  $('micro').lastElementChild.textContent = actif ? 'Arrêter' : 'Dicter';
}
/** Coupe l'écoute et ignore ce qui arriverait encore, pour ne pas réécrire un texte déjà envoyé. */
function arreter() {
  if (!ecoute) return;
  const d = ecoute;
  ecoute = null; boutonMicro(false); info('');
  d.abort();
}
$('micro').onclick = () => {
  if (ecoute) return ecoute.stop();
  const d = ecoute = new Dictee(), avant = $('texte').value.trim();
  let entendu = '', souci = '';
  d.lang = 'fr-FR';
  d.interimResults = true;
  d.onresult = e => {
    if (d !== ecoute) return;
    entendu = Array.from(e.results, r => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    $('texte').value = (avant ? avant + ' ' : '') + entendu;
    garde('brouillon', $('texte').value); ajuster();
    $('texte').scrollTop = $('texte').scrollHeight;
  };
  d.onerror = e => {
    souci = /not-allowed/.test(e.error) ? 'Le micro n\'est pas autorisé pour cette page.' : e.error === 'network' ? 'La dictée a besoin du réseau.' : '';
  };
  d.onend = () => {
    if (d !== ecoute) return;
    ecoute = null; boutonMicro(false);
    info(entendu ? '' : (souci || 'Je n\'ai rien entendu.') + ' Tu peux aussi utiliser le micro de ton clavier.');
  };
  boutonMicro(true); info('Je t\'écoute. Relis ensuite avant d\'envoyer.');
  try { d.start(); } catch { d.onend(); }
};
$('texte').onfocus = arreter;
$('debut').onsubmit = ev => {
  ev.preventDefault();
  if (!cle) garde('cle', cle = cleDe($('cle').value));
  garde('prenom', prenom = $('prenom').value.replace(/,/g, ' ').trim());
  info(''); ecran();
};
$('qui').onclick = () => { garde('prenom', prenom = ''); ecran(); $('prenom').focus(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) charger(); });
setInterval(() => { if (!document.hidden && !$('fil').hidden) charger(); }, 60000);

$('texte').value = lis('brouillon');
ecran(); ajuster();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
