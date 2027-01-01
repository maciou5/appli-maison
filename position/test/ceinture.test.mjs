import { ceinture, bascule } from '../calc.js';
import assert from 'node:assert';
const L = 200, H = 150; // dos clair, cuissard noir, limite penchée
const im = (deg, clair = 200, noir = 25) => { const p = new Uint8ClampedArray(L * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const v = y < 75 + (x - 100) * Math.tan(deg * Math.PI / 180) ? clair : noir; p.fill(v, (y * L + x) * 4, (y * L + x) * 4 + 3); } return p; };
for (const d of [-7, -3, 0, 2, 6]) assert(Math.abs(ceinture(im(d), L, H, 250).angle - d) < .6, 'angle ' + d);
assert.equal(ceinture(im(0, 60, 50), L, H, 250), null); // rien de lisible
const s = [...Array(200).keys()].map(i => 4 + 3 * Math.sin(i / 3));
assert(Math.abs(bascule(s) - 3) < .2); assert(Number.isNaN(bascule(s.map((v, i) => i % 3 ? null : v)))); console.log('OK');
