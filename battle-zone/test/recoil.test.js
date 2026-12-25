// "জিক জিক করে": the picture in a scope must not tremble when the gun is fired
import test from 'node:test'; import assert from 'node:assert/strict';
import { Recoil } from '../src/ui/recoil.js'; import { WEAPONS } from '../src/sim/config.js'; import { createMatch, cameraOf, forward } from '../src/sim/match.js';
const DT = 1 / 60, FOV = 17 * Math.PI / 180;
/** how the view moves, frame by frame, while a gun is fired for some seconds */
function fire(id, zoom, shots, dt = DT) { const r = new Recoil(() => 0.8), w = WEAPONS[id], gap = 60 / w.rpm, out = []; let next = 0, n = 0; for (let t = 0; t < shots * gap + 1.5; t += dt) { if (n < shots && t >= next) { r.add(w.kick * 0.75, zoom); next += gap; n++; } out.push(r.step(dt)); } return out; }
test('one shot through a scope: the view rises softly, comes back once and rests', () => {
  for (const dt of [1 / 60, 1 / 30]) { const m = fire('m7', 0.27, 1, dt).map(a => a.pitch), big = Math.max(...m.map(Math.abs)); assert.ok(big < FOV * 0.05, `moves ${(100 * big / FOV).toFixed(1)}% of the picture in one frame`); const signs = m.filter(a => Math.abs(a) > 1e-5).map(Math.sign); assert.ok(signs.filter((s, i) => i && s !== signs[i - 1]).length <= 1, 'goes up and down more than once'); assert.ok(Math.abs(m.at(-1)) < 1e-4); assert.ok(m.reduce((a, c) => a + c) > 0.0005, 'a shot is still felt'); }
});
test('a gun fired fast climbs without trembling', () => { for (const id of ['ak', 'm4', 'ump', 'mp5', 'skorp', 'mp40', 'm14']) { const m = fire(id, 1, 15), gap = 60 / WEAPONS[id].rpm; const run = m.slice(6, Math.floor(gap * 14 * 60)); assert.ok(id === 'm14' || run.every(a => a.pitch > -1e-4), `${id} jumps back between two shots`); assert.ok(m.reduce((a, c) => a + c.pitch, 0) > WEAPONS[id].kick, `${id} does not climb`); } });
test('through a scope the eye is at the gun: no wall behind the shooter moves the picture', () => {
  const m = createMatch({ mode: 'training', bots: 0, seed: 3 }), p = m.players[0]; p.weapons = [{ id: 'm7', mag: 5, reserve: 5 }, null]; p.cur = 0; p.ads = true; const c = cameraOf(m, p, 0.3, 0.1), f = forward(0.3, 0.1); assert.ok(Math.hypot(c.x - p.x, c.z - p.z) < 0.05); assert.ok(c.y - p.y > 1.3 && c.y - p.y < 1.9); assert.deepEqual(c.f, f); p.weapons[0].id = 'm4'; const d = cameraOf(m, p, 0.3, 0.1); assert.ok(Math.hypot(d.x - p.x, d.z - p.z) > 0.5);
});
