// Calculs d'angles et de tours de pédale. Aucune dépendance : testé à part (test/calc.test.mjs).
const DEG = 180 / Math.PI;

export function pli(h, k, a) { // pli du genou : 0 = jambe tendue
  const v1 = [k.x - h.x, k.y - h.y], v2 = [a.x - k.x, a.y - k.y];
  const c = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
  return Math.acos(Math.max(-1, Math.min(1, c))) * DEG;
}
export function mediane(t) {
  if (!t.length) return NaN;
  const s = [...t].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const quantile = (t, q) => { const s = [...t].sort((a, b) => a - b); return s[Math.round((s.length - 1) * q)]; };
const ecart = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return Math.abs(d); };

function parabole(x, y) { // moindres carrés y = c0 + c1 x + c2 x²
  const S = [0, 0, 0, 0, 0], T = [0, 0, 0];
  x.forEach((v, i) => { for (let j = 0; j < 5; j++) S[j] += v ** j; for (let j = 0; j < 3; j++) T[j] += y[i] * v ** j; });
  const M = [[S[0], S[1], S[2], T[0]], [S[1], S[2], S[3], T[1]], [S[2], S[3], S[4], T[2]]];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(M[i][i]) < 1e-9) return [mediane(y), 0, 0];
    for (let r = 0; r < 3; r++) if (r !== i) { const q = M[r][i] / M[i][i]; for (let c = i; c < 4; c++) M[r][c] -= q * M[i][c]; }
  }
  return [0, 1, 2].map(i => M[i][3] / M[i][i]);
}

// images : [{t (ms), h, k, a, e, c, p}] points en pixels (hanche, genou, cheville, épaule, coude, poignet)
// Le tour de pédale est lu sur la cheville : on cale une ellipse sur sa trajectoire, puis on lit la phase.
export function analyser(images) {
  const im = images.filter(i => i.h && i.k && i.a);
  if (im.length < 20) return { ok: false, raison: 'Trop peu d\'images où la jambe est visible.' };
  const xs = im.map(i => i.a.x), ys = im.map(i => i.a.y);
  const x0 = quantile(xs, .03), x1 = quantile(xs, .97), y0 = quantile(ys, .03), y1 = quantile(ys, .97);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  const jambe = mediane(im.map(i => Math.hypot(i.k.x - i.a.x, i.k.y - i.a.y)));
  if (ry < jambe * .15 || rx < jambe * .1) return { ok: false, raison: 'Je ne vois pas de pédalage.' };
  // phase : 90 = pied en bas, 270 = pied en haut (axe y vers le bas)
  let cumul = 0, prec = null;
  const pts = im.map(i => {
    const ph = Math.atan2((i.a.y - cy) / ry, (i.a.x - cx) / rx) * DEG;
    if (prec !== null) { let d = ph - prec; if (d > 180) d -= 360; if (d < -180) d += 360; cumul += d; }
    prec = ph;
    return { ...i, ph, cumul, f: pli(i.h, i.k, i.a) };
  });
  const sens = Math.sign(cumul) || 1;
  const tours = Math.abs(cumul) / 360;
  const duree = (im[im.length - 1].t - im[0].t) / 60000;
  if (im.length / Math.max(1, tours) < 6) return { ok: false, lent: true, raison: 'Le téléphone est trop lent pour mesurer en direct. Filme avec l\'appareil photo, puis touche « Analyser une vidéo ».' };
  // Regrouper par tour : on coupe quand le pied passe en haut, pour que le bas reste d'un seul tenant.
  const depart = pts[0].ph + 90; // distance au point haut (270 = -90)
  const groupes = new Map();
  for (const p of pts) {
    const n = Math.floor((sens * (p.cumul + depart)) / 360);
    if (!groupes.has(n)) groupes.set(n, []);
    groupes.get(n).push(p);
  }
  // Autour du point bas, l'angle suit une petite courbe : on l'ajuste sur tous les tours, puis on
  // ramène chaque image à la valeur exactement en bas (sinon la moyenne surestime le pli).
  const u = p => { let d = p.ph - 90; if (d > 180) d -= 360; if (d < -180) d += 360; return sens * d; };
  const pres = pts.filter(p => Math.abs(u(p)) <= 35);
  let garde = pres, co = [0, 0, 0];
  for (let i = 0; i < 3 && garde.length > 6; i++) {
    co = parabole(garde.map(u), garde.map(p => p.f));
    const res = p => Math.abs(p.f - co[0] - co[1] * u(p) - co[2] * u(p) ** 2);
    const lim = Math.max(4, 3 * mediane(pres.map(res)));
    garde = pres.filter(p => res(p) <= lim);
  }
  const bas = [], images_bas = [];
  for (const g of groupes.values()) {
    const b = g.filter(p => Math.abs(u(p)) <= 25);
    if (!b.length) continue;
    bas.push(mediane(b.map(p => p.f - co[1] * u(p) - co[2] * u(p) ** 2)));
    images_bas.push(b.reduce((m, p) => Math.abs(u(p)) < Math.abs(u(m)) ? p : m));
  }
  if (bas.length < 5) return { ok: false, raison: 'Moins de 5 tours de pédale mesurés.' };
  const med = mediane(bas);
  // on écarte les tours où la détection a décroché
  const mad = mediane(bas.map(v => Math.abs(v - med))) || .5;
  const bons = bas.filter(v => Math.abs(v - med) <= Math.max(4, 4 * mad));
  const moy = bons.reduce((s, v) => s + v, 0) / bons.length;
  const sd = Math.sqrt(bons.reduce((s, v) => s + (v - moy) ** 2, 0) / Math.max(1, bons.length - 1));
  const haut = pts.filter(p => ecart(p.ph, 270) <= 20).map(p => p.f);
  const avecBras = pts.filter(p => p.e && p.c && p.p);
  const avecDos = pts.filter(p => p.e);
  // pied : pente talon -> pointe quand la pédale est en bas (positif = pointe vers le bas), et angle tibia-pied
  const avecPied = pts.filter(p => p.tl && p.or && Math.abs(u(p)) <= 20);
  const pente = p => Math.atan2(p.or.y - p.tl.y, Math.abs(p.or.x - p.tl.x)) * DEG;
  const coin = p => 180 - pli(p.k, p.a, { x: p.a.x + p.or.x - p.tl.x, y: p.a.y + p.or.y - p.tl.y });
  const typique = images_bas.reduce((m, p) => Math.abs(p.f - moy) < Math.abs(m.f - moy) ? p : m);
  return {
    ok: true, bas: moy, dispersion: sd, tours: bons.length, toursVus: bas.length,
    haut: mediane(haut), cadence: duree > 0 ? tours / duree : NaN,
    dos: mediane(avecDos.map(p => Math.atan2(p.h.y - p.e.y, Math.abs(p.e.x - p.h.x)) * DEG)),
    coude: avecBras.length > 10 ? mediane(avecBras.map(p => pli(p.e, p.c, p.p))) : NaN,
    pied: avecPied.length > 10 ? mediane(avecPied.map(pente)) : NaN, cheville: avecPied.length > 10 ? mediane(avecPied.map(coin)) : NaN,
    chevilleHaut: mediane(pts.filter(p => p.tl && p.or && ecart(p.ph, 270) <= 20).map(coin)),
    cuisse: mediane(pres.filter(p => Math.abs(u(p)) <= 20).map(p => Math.atan2(Math.abs(p.k.x - p.h.x), p.k.y - p.h.y) * DEG)),
    hanche: mediane(pts.filter(p => p.e && ecart(p.ph, 270) <= 20).map(p => 180 - pli(p.e, p.h, p.k))),
    image: typique.n, ips: im.length / (duree * 60), fiable: bons.length >= 8 && sd <= 4 && bons.length / bas.length >= .7
  };
}

// Repères : revue du 01/01/2027. Pli lu en pédalant doucement, pédale tout en bas : 33 à 43° ; pour un genou
// sensible à l'avant, viser le bas de la plage (33 à 38°) et ne pas dépasser 40°.
export const ZONE = { min: 28, cible0: 33, cible1: 38, max: 40 };
export function conseil(pli) {
  const f = Math.round(pli);
  if (f < 28) return { etat: 'haut', titre: 'Selle sans doute trop haute', action: 'Vérifie d\'abord la mesure, debout jambe tendue, avant de baisser.' };
  if (f < 33) return { etat: 'limite', titre: 'Encore un peu haute', action: 'Baisse de 5 mm, puis refilme.' };
  if (f <= 38) return { etat: 'bon', titre: 'Dans la cible', action: 'Garde cette hauteur et essaie-la plusieurs séances.' };
  if (f <= 40) return { etat: 'limite', titre: 'Un peu basse', action: 'Ne baisse pas davantage.' };
  return { etat: 'bas', titre: 'Selle sans doute trop basse', action: 'Remonte de 5 mm, puis refilme.' };
}
// Correction à ajouter au pli lu, d'après la vidéo debout filmée avec les mêmes gommettes (0 si l'écart est trop grand).
export const correction = debout => Number.isFinite(debout) && Math.abs(10 - debout) <= 12 ? 10 - debout : 0;
// Conseil pour un test, avec le pli déjà corrigé : tient compte de la lecture debout et du mètre.
// trop : hauteur de selle moins 0,885 x entrejambe, en cm (repère grossier).
export const SELLE = .885;
export const DEBOUT = 10; // angle lu d'ordinaire sur une jambe droite, debout
export function conseilTest(pli, debout, trop, bec) {
  const c = conseil(pli), e = Number.isFinite(debout) ? DEBOUT - debout : 0;
  if (Math.abs(e) > 12) return { etat: 'limite', titre: 'Mesure à vérifier', action: 'Ne touche pas à la selle. Mets tes vidéos dans le Drive, Claude vérifie les points.', pourquoi: `l'appli lit ${Math.round(pli)}° sur le vélo, mais debout, jambe tendue, elle lit ${Math.round(debout)}° au lieu d'environ ${DEBOUT}°. L'écart est trop grand pour le corriger.` };
  if (Math.round(pli) >= 28) return c;
  if (!Number.isFinite(debout)) return { ...c, action: 'Avant de baisser, vérifie la mesure : filme-toi debout, jambe tendue.' };
  if (!Number.isFinite(trop)) return { ...c, action: 'Avant de baisser, mesure ton entrejambe et ta hauteur de selle.' };
  if (trop > 1.5 && !Number.isFinite(bec)) return { ...c, action: 'Avant de baisser, mesure l\'inclinaison de la selle.' };
  if (trop > 1.5 && bec > 25) return { ...c, action: `Le bec est ${Math.round(bec)} mm plus bas que l'arrière, c'est trop penché. Redresse la selle avant de la baisser, puis remesure et refilme.` };
  return trop > 1.5 ? { ...c, action: 'Baisse de 10 mm, pas plus, puis refilme. Si une douleur monte de 2 points, reviens en arrière.' } : { etat: 'limite', titre: 'Les mesures se contredisent', action: 'Ne touche pas à la selle. Mets tes vidéos dans le Drive, Claude vérifie les points.', pourquoi: 'la vidéo dit que la selle est trop haute, le mètre dit que non.' };
}

// Vue de dos : pente du haut du cuissard (peau ou maillot clair au-dessus, noir en dessous).
// px = pixels RGBA d'une zone larg × haut posée sur le bas du dos ; tronc = hauteur épaules-hanches en pixels.
export function ceinture(px, larg, haut, tronc) {
  const k = Math.max(4, Math.round(tronc * .03)), pts = [];
  const gris = (x, y) => { const i = (y * larg + x) * 4; return px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11; };
  for (let n = 0; n < 32; n++) {
    const x = Math.round((.05 + .9 * n / 31) * (larg - 1)), c = [];
    for (let y = 0; y < haut; y++) { let s = 0, q = 0; for (let d = -2; d <= 2; d++) if (x + d >= 0 && x + d < larg) { s += gris(x + d, y); q++; } c.push(s / q); }
    let m = 30, ym = -1; for (let y = 0; y + k < haut; y++) if (c[y] - c[y + k] > m) { m = c[y] - c[y + k]; ym = y + k / 2; }
    if (ym >= 0) pts.push([x, ym]);
  }
  if (pts.length < 20) return null;
  const my = mediane(pts.map(p => p[1])); let g = pts.filter(p => Math.abs(p[1] - my) < tronc * .12), a = 0, b = my;
  for (let t = 0; t < 3; t++) {
    if (g.length < 16) return null;
    const mx = g.reduce((s, p) => s + p[0], 0) / g.length, mm = g.reduce((s, p) => s + p[1], 0) / g.length;
    a = g.reduce((s, p) => s + (p[0] - mx) * (p[1] - mm), 0) / g.reduce((s, p) => s + (p[0] - mx) ** 2, 0); b = mm - a * mx;
    g = pts.filter(p => Math.abs(p[1] - a * p[0] - b) < Math.max(2, tronc * .02));
  }
  return g.length < 16 ? null : { angle: Math.atan(a) * DEG, a, b };
}
// angles : pente image par image (null si illisible). La demi-amplitude ne dépend pas d'un téléphone penché.
export function bascule(angles) {
  const t = angles.filter(Number.isFinite);
  return t.length < 30 || t.length < angles.length * .5 ? NaN : (quantile(t, .95) - quantile(t, .05)) / 2;
}
