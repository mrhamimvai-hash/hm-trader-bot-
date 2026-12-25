import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { KINDS, ROOM, bays, codes, makeRoom, openBays } from '../src/view/shops.js';
const atlas = JSON.parse(readFileSync(new URL('../public/town/shops.json', import.meta.url))), house = { kind: 1, hx: 7, hz: 5, seed: 0.37, x: 10, z: 20, rot: 0.4, floors: 2 };
test('every bay of a house with shops has its own code, and the wall hears the same as the rooms', () => {
  const b = bays(house); assert.equal(b.length, Math.round(14 / 3.1)); assert.ok(b.every(k => Number.isInteger(k) && k >= 0 && k < 12)); assert.deepEqual(bays(house), b);
  const [p, q] = codes(b, false), at = k => Math.floor((k < 5 ? p : q) / 16 ** (k % 5)) % 16; b.slice(0, 10).forEach((k, i) => assert.equal(at(i), k)); assert.equal(codes(b, true)[0] - p, 2 ** 20); assert.equal(Math.fround(codes(Array(10).fill(11), true)[0]), codes(Array(10).fill(11), true)[0]);
});
test('a house too shallow for a room has its shutters down', () => { for (let s = 0; s < 1; s += 0.07) assert.ok(bays({ ...house, hz: 0.7, seed: s }).every(k => k > 7)); });
test('most shops are open and every kind turns up', () => { const all = []; for (let s = 0; s < 1; s += 0.004) all.push(...bays({ ...house, seed: s })); const open = all.filter(k => k < 8); assert.ok(open.length / all.length > 0.55); assert.equal(new Set(open).size, KINDS.length); });
test('the rooms are full of solid things and stay between their own walls', () => {
  KINDS.forEach((name, k) => { for (const v of [0, 1]) { const { geometry: g, keeper } = makeRoom(atlas, k, v), p = g.attributes.position, n = g.attributes.normal; g.computeBoundingBox(); const { min, max } = g.boundingBox, tris = g.index.count / 3;
    assert.ok(tris > 700 && tris < 9500, `${name} ${tris}`); assert.ok(min.x > -ROOM.w / 2 - 0.12 && max.x < ROOM.w / 2 + 0.12, name + ' x'); assert.ok(min.z > -ROOM.d - 0.06 && max.z < 0.45, `${name} z ${min.z} ${max.z}`); assert.ok(min.y > -0.12 && max.y < ROOM.h + 0.12, `${name} y ${max.y}`);
    for (let i = 0; i < p.count; i++) { assert.ok(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))); assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.01); } const u = g.attributes.uv; for (let i = 0; i < u.count; i++) assert.ok(u.getX(i) >= 0 && u.getX(i) <= 1 && u.getY(i) >= 0 && u.getY(i) <= 1);
    assert.ok(keeper.z < -0.3 && keeper.z > -ROOM.d + 0.2 && Math.abs(keeper.x) < ROOM.w / 2 - 0.25, name + ' keeper'); } });
});
test('a room opens exactly behind its bay and looks out of the front of the house', () => {
  const o = openBays(house); assert.ok(o.length); const w = 14 / bays(house).length, c = Math.cos(house.rot), s = Math.sin(house.rot);
  for (const q of o) { const dx = q.x - house.x, dz = q.z - house.z, u = dx * c - dz * s, v = dx * s + dz * c; assert.ok(Math.abs(v - house.hz) < 1e-6); assert.ok(Math.abs(u - (-7 + (q.bay + 0.5) * w)) < 1e-6); assert.ok(Math.abs(q.sx * 3.1 - w) < 1e-6); assert.ok(q.sz * ROOM.d < house.hz * 2); }
});
