import test from 'node:test'; import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js'; import { makeNav } from '../src/sim/nav.js'; import { roomsOf } from '../src/sim/rooms.js';
const flat = (h, x, z) => { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = x - h.x, dz = z - h.z; return [dx * c - dz * s, dx * s + dz * c]; };
for (const map of ['city', 'village']) {
  const w = createWorld(map), all = w.furniture;
  test(`${map}: nearly every house has furniture, and the same each time`, () => { const homes = w.houses.filter(h => h.style !== 'factory'), n = homes.filter(h => all.filter(f => f.house === h).length >= 3).length; assert.ok(n > homes.length * 0.9, `${n} of ${homes.length}`); assert.deepEqual(createWorld(map).furniture.map(f => [f.item, f.x, f.z]), all.map(f => [f.item, f.x, f.z])); });
  test(`${map}: furniture stands inside, on the floor, clear of the doors and of each other`, () => {
    for (const h of w.houses) { const mine = all.filter(f => f.house === h && f.obs), rooms = roomsOf(h); for (const f of mine) { const [x, z] = flat(h, f.x, f.z); assert.ok(Math.abs(f.y - h.y) < 0.12, `${f.item} ${f.y - h.y}`); assert.ok(rooms.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1), `${h.style} ${f.item} ${x} ${z}`); for (const r of rooms) for (const d of r.doors) assert.ok(Math.hypot(x - d.x, z - d.z) > 0.9, `${f.item} in the door`); for (const g of mine) if (g !== f) assert.ok(Math.hypot(g.x - f.x, g.z - f.z) > 0.3); } }
  });
  test(`${map}: things to find stay free, and bots reach them as well as in empty rooms`, () => {
    const v = createWorld(map), inside = v.lootSpots.filter(s => s.inside); for (const s of inside) { const p = { x: s.x, y: s.y, z: s.z }; v.collide(p, 0.3, 1.5); assert.ok(p.x === s.x && p.z === s.z, 'covered'); }
    const lost = () => { const nav = makeNav(v); return inside.filter(s => { const h = v.houses.reduce((a, b) => (Math.hypot(b.x - s.x, b.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? b : a)), e = h.door && nav.path(h.door, s).at(-1); return e && Math.hypot(e.x - s.x, e.z - s.z) > 1.3; }).length; }, full = lost(); for (const f of v.furniture) if (f.obs) v.remove(f.obs); const empty = lost(); assert.ok(full <= empty + inside.length * 0.01, `${full} instead of ${empty} of ${inside.length}`);
  });
}
test('a shot does not go through a cupboard', () => { const w = createWorld('village'), f = w.furniture.find(f => f.item === 'cabinet'), r = w.raycast(f.x, f.y + 3, f.z, 0, -1, 0, 5); assert.equal(r.obs?.kind, 'roof'); const q = w.raycast(f.x, f.y + 2, f.z, 0, -1, 0, 5); assert.equal(q.obs, f.obs); });
for (const map of ['city', 'village']) test(`${map}: who comes down on or beside furniture stays in the room`, () => {
  const w = createWorld(map); let n = 0, out = 0; for (const f of w.furniture.filter(f => f.obs)) { const h = f.house, R = roomsOf(h), [fx, fz] = flat(h, f.x, f.z), r = R.find(r => fx > r.x0 && fx < r.x1 && fz > r.z0 && fz < r.z1); for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6]]) {
    const cl = (v, lo, hi) => Math.min(hi - 0.35, Math.max(lo + 0.35, v)), q = h.at(cl(fx + a * 0.9, r.x0, r.x1), cl(fz + b * 0.9, r.z0, r.z1)), p = { x: q.x, y: h.y + 0.05, z: q.z }; for (let i = 0; i < 12; i++) w.collide(p, 0.35, 1.5); const [x, z] = flat(h, p.x, p.z); n++; if (x < r.x0 - 0.05 || x > r.x1 + 0.05 || z < r.z0 - 0.05 || z > r.z1 + 0.05) out++; } }
  assert.ok(out === 0, `${out} of ${n} went through a wall`);
});
