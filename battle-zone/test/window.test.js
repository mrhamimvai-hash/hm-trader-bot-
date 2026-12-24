// "যে কোন ঘরে জানালা দিয়ে জাম্প করে ঢোকা যায়": every window of every house, from both sides, on both maps
import test from 'node:test'; import assert from 'node:assert/strict';
import { createMatch, step, windowNear } from '../src/sim/match.js'; import { createWorld } from '../src/sim/world.js'; import { createCity } from '../src/sim/city.js';
const DT = 1 / 60, NO = { mx: 0, mz: 0 };
function setup(world) { const m = createMatch({ mode: 'training', bots: 0, seed: 2, world }); m.players.length = 1; m.cars.length = 0; for (const o of [...m.world.obstacles]) if (o.car) m.world.remove(o); return m; }
function stand(m, q, out) { const p = m.players[0], s = out ? 1 : -1, x = q.x + q.nx * s * 0.62, z = q.z + q.nz * s * 0.62; Object.assign(p, { x, z, y: m.world.groundAt(x, z, q.y - 0.6), vx: 0, vy: 0, vz: 0, state: 'ground', grounded: true, vault: null, yaw: Math.atan2(q.nx * s, q.nz * s), pitch: 0, hp: 200, alive: true }); return p; }
const side = (q, p) => (p.x - q.x) * q.nx + (p.z - q.z) * q.nz;
for (const [name, make] of [['the city', () => createCity()], ['the village', () => createWorld(7)]]) test(`${name}: one jump takes you in through any window, another one out`, () => {
  const m = setup(make()), all = m.world.houses.flatMap(h => (h.windows || []).map(q => [h, q])); assert.ok(all.length >= m.world.houses.length, `${all.length} windows in ${m.world.houses.length} houses`); const bad = [], shut = []; let n = 0;
  for (const [h, q] of all) for (const out of [true, false]) {
    const p = stand(m, q, out), x0 = p.x, z0 = p.z; m.world.collide(p, 0.35, 1.7); if (Math.hypot(p.x - x0, p.z - z0) > 0.25) continue; n++; // something stands right before this window
    assert.ok(windowNear(m, p), 'the button shows it'); const other = [0.6, 0.8, 1.05].every(d => { const s = out ? -1 : 1, X = q.x + q.nx * s * d, Z = q.z + q.nz * s * d, y = m.world.groundAt(X, Z, q.y + 0.35), t = { x: X, z: Z, y }; m.world.collide(t, 0.33, 1.7); return Math.hypot(t.x - X, t.z - Z) > 0.03; }); let top = -9; for (let i = 0; i < 60; i++) { step(m, DT, { ...NO, yaw: p.yaw, pitch: 0, jump: i === 0 }); top = Math.max(top, p.y); }
    const d = side(q, p) * (out ? 1 : -1), free = { ...p }; m.world.collide(free, 0.35, 1.7); if (d > -0.3 || !p.grounded || Math.hypot(free.x - p.x, free.z - p.z) > 0.05 || p.vault) (other ? shut : bad).push([h.style, out, d.toFixed(2)]);
  }
  assert.ok(n > all.length, `only ${n} of ${all.length * 2} tried`); assert.deepEqual(bad.slice(0, 5), [], `${bad.length} of ${n} windows do not work`); assert.ok(shut.length < n * 0.025, `${shut.length} of ${n} have a neighbour's wall in front`);
});
test('away from a window, or with the back to it, the jump stays a jump', () => { const m = setup(createWorld(7)), q = m.world.houses[0].windows[0], p = stand(m, q, true); p.yaw += Math.PI; step(m, DT, { ...NO, yaw: p.yaw, jump: true }); assert.equal(p.vault, null); assert.ok(p.vy > 5); });
test('nobody shoots while climbing, and running along with the stick towards the window is enough', () => { const m = setup(createWorld(7)), q = m.world.houses[0].windows[0], p = stand(m, q, true); p.weapons[0] = { id: 'ar', mag: 30, reserve: 0 }; p.cur = 0; p.yaw += Math.PI / 2; for (let i = 0; i < 12; i++) { step(m, DT, { mx: 1, mz: 0, yaw: p.yaw, jump: i === 0, fire: true }); if (i > 0) assert.ok(p.vault); } assert.ok(p.weapons[0].mag >= 29); });
