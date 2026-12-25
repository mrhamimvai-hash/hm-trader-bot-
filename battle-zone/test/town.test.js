import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { readTown, CHUNK } from '../src/sim/town.js';
/** a small town: two houses, a street, a bridge over a river */
function small() {
  const n = 2, b = new ArrayBuffer(n * 10), u = new Uint16Array(b, 0, n * 4), v = new Uint8Array(b, n * 8, n * 2); const X0 = -256, Z0 = -256;
  [[-100, -100, 5, 4, 0, 3 + (1 << 4)], [60, 40, 3, 6, 64, 1 + (2 << 4)]].forEach(([x, z, hx, hz, rot, f], i) => { u[i] = (x - X0) * 5; u[n + i] = (z - Z0) * 5; u[2 * n + i] = hx * 20; u[3 * n + i] = hz * 20; v[i] = rot; v[n + i] = f; });
  const river = [-40, -256, 0, -256, 0, 256, -40, 256];
  return readTown(b, { box: [X0, Z0, 256, 256], count: n, names: ['Station Road'], kinds: ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'track', 'pedestrian', 'footway', 'path', 'steps', 'rail'], lines: [[1, 0, 0, [-1000, 0, -250, 0]], [1, 0, 1, [-250, 0, 250, 0]], [5, -1, 0, [250, 0, 250, 600]]], water: [{ k: 'river', n: null, p: river, h: [] }], canals: [], land: [], places: [] });
}
test('a house keeps its place, size, turn, floors and use', () => { const t = small(), h = t.house(0), g = t.house(1); assert.deepEqual([h.x, h.z, h.hx, h.hz, h.floors, h.kind], [-100, -100, 5, 4, 3, 1]); assert.ok(Math.abs(g.rot - Math.PI / 2) < 1e-6); assert.equal(g.kind, 2); });
test('houses are found by the square they stand in', () => { const t = small(), c = t.chunkOf(-100, -100); assert.deepEqual(t.housesIn(...c), [0, 1]); const [a, b] = t.housesIn(...t.chunkOf(200, 200)); assert.equal(a, b); assert.equal(CHUNK, 128); });
test('the ground sinks into the river and is flat elsewhere', () => { const t = small(); assert.ok(t.ground(-20, 100) < -2); assert.equal(t.ground(-120, 100), 0); assert.ok(t.ground(-39.5, 100) > -1); });
test('a road tells its name, direction and distance', () => { const t = small(), r = t.roadAt(-150, 8); assert.equal(r.name, 'Station Road'); assert.ok(Math.abs(r.d - 8) < 1e-6); assert.ok(Math.abs(Math.abs(r.dx) - 1) < 1e-6); });
test('a bridge rises over the water and comes down at both ends', () => { const t = small(); assert.ok(t.floor(-20, 0, 9) > 2); assert.ok(t.floor(-249, 0, 9) < 0.3); assert.ok(t.floor(-20, 0, -1) < 0, 'below the bridge is the river'); assert.equal(t.floor(-20, 40, 9), t.ground(-20, 40)); });
test('open ground inside the town is not a field', () => { const t = small(); assert.ok(t.region(-100, -100) < 0.05); assert.ok(t.crowd(-100, -100) > t.crowd(200, 200)); });
test('walls push out what drives into them', () => { const t = small(), p = { x: -96, y: 0, z: -100 }; t.collide(p, 1, 1.5); assert.ok(p.x >= -94.001 || Math.abs(p.z + 100) >= 4.999); const q = { x: 0, y: 3, z: 100 }; t.collide(q, 1, 1.5); assert.deepEqual([q.x, q.z], [0, 100]); });
test('the real town: every house, the river and the streets are there', () => {
  const f = fs.readFileSync('public/town/town.bin'), t = readTown(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), JSON.parse(fs.readFileSync('public/town/town.json')));
  assert.ok(t.count > 130000); let n = 0; for (let i = 0; i < t.cols; i++) for (let j = 0; j < t.rows; j++) { const [a, b] = t.housesIn(i, j); n += b - a; } assert.equal(n, t.count);
  for (let k = 0; k < t.count; k += 997) { const h = t.house(k), [a, b] = t.housesIn(...t.chunkOf(h.x, h.z)); assert.ok(k >= a && k < b); assert.ok(h.floors >= 1 && h.floors < 16); }
  assert.ok(t.region(-512, -1450) > 0.12, 'the park at the Circuit House'); assert.ok(t.region(-1900, -3600) < 0.12, 'fields across the river');
  let wet = 0; for (let z = -2500; z < 0; z += 20) if (t.ground(300, z) < -1.5) wet++; assert.ok(wet > 3, 'the Brahmaputra is north of the town'); assert.ok(t.lines.filter(l => l.kind === 'rail').length > 20);
});
