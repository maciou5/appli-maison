import { analyser, pli, conseil, conseilTest, correction } from '../calc.js';
import assert from 'node:assert';
// Jambe artificielle : pédalier, hanche fixe, cuisse et tibia de 47 cm, cheville sur un cercle.
function film({ haut, tpm = 85, ips = 25, s = 20, bruit = 0, sens = 1, sautes = 0, r = 17.5 }) {
  const im = []; let g = 7; const al = () => (g = (g * 16807) % 2147483647) / 2147483647 - .5;
  for (let n = 0; n < ips * s; n++) {
    const t = n * 1000 / ips + al() * 8, w = sens * t / 60000 * tpm * 2 * Math.PI;
    const a = { x: r * Math.cos(w), y: r * Math.sin(w) }, h = { x: 18, y: -haut };
    const d = Math.hypot(h.x - a.x, h.y - a.y), m = { x: (h.x + a.x) / 2, y: (h.y + a.y) / 2 };
    const q = Math.sqrt(Math.max(0, 47 * 47 - d * d / 4));
    let nx = (a.y - h.y) / d, ny = -(a.x - h.x) / d; if (nx > 0) { nx = -nx; ny = -ny; }
    const k = { x: m.x + nx * q, y: m.y + ny * q };
    const b = p => ({ x: 8 * p.x + al() * bruit + 500, y: 8 * p.y + al() * bruit + 900 });
    const o = { t, n, h: b(h), k: b(k), a: b(a), e: b({ x: h.x - 35, y: h.y - 45 }) };
    if (sautes && n % sautes === 0) o.k = b({ x: 40, y: 0 });
    im.push(o);
  }
  return im;
}
const vrai = haut => { const d = Math.hypot(18, haut + 17.5); return 2 * Math.acos(d / 94) * 180 / Math.PI; };
for (const haut of [72, 71, 70, 69]) for (const o of [{}, { bruit: 12 }, { sens: -1, bruit: 8 }, { ips: 12, bruit: 8 }, { sautes: 31 }, { tpm: 60 }, { tpm: 95, ips: 30, bruit: 8 }]) {
  const r = analyser(film({ haut, ...o })); assert(r.ok, JSON.stringify(o) + r.raison);
  const tpm = o.tpm ?? 85;
  console.log(haut, JSON.stringify(o), 'vrai', vrai(haut).toFixed(1), 'lu', r.bas.toFixed(1), '±', r.dispersion.toFixed(1), 'tr/min', r.cadence.toFixed(0), r.tours, r.fiable);
  assert(Math.abs(r.bas - vrai(haut)) < 2); assert(Math.abs(r.cadence - tpm) < 3); assert(Math.abs(r.dos - 52.1) < 2);
}
assert(!analyser([]).ok); assert(!analyser(film({ haut: 70, tpm: 0, bruit: 4 })).ok);
assert.equal(Math.round(pli({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })), 90);
assert.equal(conseil(25).etat, 'haut'); assert.equal(conseil(36).etat, 'bon'); assert.equal(conseil(42).etat, 'bas');
assert.match(conseilTest(20, NaN, NaN).action, /debout/); assert.match(conseilTest(20, 9, NaN).action, /entrejambe/); assert.match(conseilTest(20, 9, 2.5, 10).action, /10 mm/);
assert.match(conseilTest(20, 9, 2.5).action, /inclinaison/); assert.match(conseilTest(20, 9, 2.5, 40).action, /Redresse/);
assert.match(conseilTest(20, 9, .3).action, /Ne touche pas à la selle/); assert.equal(conseilTest(24 + correction(0), 0, 2.5).etat, 'bon'); assert.equal(correction(-5), 0); assert.equal(correction(NaN), 0); assert.equal(conseilTest(24, -5, 2.5).titre, 'Mesure à vérifier'); assert.equal(conseilTest(35, 9, .3).etat, 'bon');
console.log('OK');
