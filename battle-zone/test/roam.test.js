import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { readTown } from '../src/sim/town.js'; import { createRoam, recentre, callCar, FLEET, FAR_OUT } from '../src/sim/roam.js'; import { createMatch, step } from '../src/sim/match.js'; import { carOf, enter, specOf } from '../src/sim/cars.js'; import { lane } from '../src/sim/traffic.js';
const f = fs.readFileSync('public/town/town.bin'), town = readTown(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), JSON.parse(fs.readFileSync('public/town/town.json')));
const visit = (n = 0, traffic = 0) => { const world = createRoam(town, town.towns[n]); return { world, m: createMatch({ mode: 'roam', world, traffic, seed: 3 + n }) }; }, DT = 1 / 60, run = (m, s, inp = { mx: 0, mz: 0 }) => { for (let i = 0; i < s * 60; i++) step(m, DT, typeof inp === 'function' ? inp(m) : inp); };

test('in every upazila one starts on dry ground with all five vehicles at hand', () => {
  town.towns.forEach((q, n) => { const { m } = visit(n), me = m.players[0]; assert.equal(m.players.length, 1); assert.deepEqual(m.cars.map(c => c.kind).sort(), [...FLEET].sort(), q.bn); assert.ok(me.y > -0.1, q.bn); for (const c of m.cars) assert.ok(Math.hypot(c.x - me.x, c.z - me.z) < 62, `${q.bn}: ${c.kind} is near`); const x = me.x, z = me.z; run(m, 0.5); assert.ok(Math.hypot(me.x - x, me.z - z) < 0.05, q.bn + ': nobody is pushed out of a wall'); });
});
test('nobody can shoot, heal or put up walls while roaming', () => { const { m } = visit(), me = m.players[0]; const seen = new Set(); for (let i = 0; i < 90; i++) for (const e of step(m, DT, { mx: 0, mz: 0, fire: true, ads: true, wall: true, skill: true, heal: true })) seen.add(e.t); assert.deepEqual([...seen], []); assert.equal(m.walls.length, 0); assert.equal(me.ads, false); });
test('houses and trees stop a runner', () => {
  const { world, m } = visit(), me = m.players[0]; const [i, j] = town.chunkOf(world.start.x, world.start.z), [a] = town.housesIn(i, j), h = town.house(a), c = Math.cos(h.rot), s = Math.sin(h.rot), out = h.hz + 0.2; const p = { x: h.x + s * (out - 0.1) - world.ox, y: 0, z: h.z + c * (out - 0.1) - world.oz }; world.collide(p, 0.35, 1.7); const dx = p.x + world.ox - h.x, dz = p.z + world.oz - h.z, lx = dx * c - dz * s, lz = dx * s + dz * c; assert.ok(Math.abs(lx) >= h.hx + 0.349 || Math.abs(lz) >= h.hz + 0.349);
  const t = town.treesIn(i, j)[0] || town.treesIn(i + 1, j)[0], q = { x: t.x - world.ox + 0.1, y: 0, z: t.z - world.oz }; world.collide(q, 0.35, 1.7); assert.ok(Math.hypot(q.x + world.ox - t.x, q.z + world.oz - t.z) > 0.5); assert.ok(me.alive);
});
test('a ray ends at a wall, so the camera stays outside', () => { const { world } = visit(), [i, j] = town.chunkOf(world.start.x, world.start.z), [a] = town.housesIn(i, j), h = town.house(a), x = h.x - world.ox, z = h.z - world.oz, D = 40, r = world.raycast(x + D, 1, z, -1, 0, 0, D); assert.ok(r.obs, 'something is hit'); assert.ok(r.t < D - Math.min(h.hx, h.hz) + 0.01); });
test('0, 0 moves along with the visitor and nothing jumps', () => {
  const { world, m } = visit(), me = m.players[0]; assert.equal(recentre(m), null); me.x += FAR_OUT + 40; const c = m.cars[0], abs = o => [o.x + world.ox, o.z + world.oz].map(v => +v.toFixed(6)), before = [abs(me), abs(c), abs(c.obs)], h = world.height(me.x, me.z), d = recentre(m); assert.ok(d.x % 128 === 0 && d.z % 128 === 0); assert.ok(Math.hypot(me.x, me.z) < 200); assert.deepEqual([abs(me), abs(c), abs(c.obs)], before); assert.equal(world.height(me.x, me.z), h);
});
test('the district has an end that nobody crosses', () => {
  const world = createRoam(town, town.towns[0]), m = createMatch({ mode: 'roam', world, traffic: 0 }), me = m.players[0]; let X = world.start.x; while (town.within(X, world.start.z)) X += 50; me.x = X - 60 - world.ox; me.z = world.start.z - world.oz; while (!world.inside(me.x, me.z)) me.x -= 5; me.y = 0; for (let i = 0; i < 60 * 25; i++) { step(m, DT, { mx: 1, mz: 0, yaw: 0 }); assert.ok(world.inside(me.x, me.z)); } assert.ok(world.edge);
});
test('one can get in, drive off along the road and call another vehicle', () => {
  const { world, m } = visit(), me = m.players[0], c = m.cars.find(q => q.kind === 'jeep'); for (const o of [...m.cars]) if (o !== c) { world.remove(o.obs); m.cars.splice(m.cars.indexOf(o), 1); } assert.ok(enter(m, me, c)); const x = c.x, z = c.z; run(m, 4, { mx: 0, mz: 1, yaw: 0 }); assert.equal(carOf(m, me), c); assert.ok(Math.hypot(c.x - x, c.z - z) > 12, 'it moved ' + Math.hypot(c.x - x, c.z - z)); const y = world.floor(c.x, c.z, c.y); assert.ok(Math.abs(c.y - y) < 0.6);
  const w = visit(4), n = w.m.cars.length, d = callCar(w.m, 'super'); assert.ok(d); assert.equal(w.m.cars.length, n + 1); assert.ok(Math.hypot(d.x - w.m.players[0].x, d.z - w.m.players[0].z) < 62); for (let i = 0; i < 20; i++) callCar(w.m, 'bike'); assert.ok(w.m.cars.length <= 11, 'not without end');
});
test('from every start each vehicle can drive away', () => { town.towns.forEach((q, n) => { for (const kind of FLEET) { const { m } = visit(n), me = m.players[0], c = m.cars.find(k => k.kind === kind); enter(m, me, c); const x = c.x, z = c.z; let far = 0; for (let i = 0; i < 180; i++) { step(m, DT, { mx: 0, mz: 1, yaw: 0 }); far = Math.max(far, Math.hypot(c.x - x, c.z - z)); } assert.ok(far > 5, `${q.bn}: ${kind} moved ${far.toFixed(1)} m`); } }); });
test('traffic keeps to its streets, on the left, and through no house', () => {
  const { world, m } = visit(0, 12); let far = 0, n = 0, still = 0; run(m, 1); assert.ok(m.cars.filter(c => c.ai).length >= 8, 'cars are about'); for (let i = 0; i < 60 * 25; i++) { step(m, DT); if (i % 10) continue; for (const c of m.cars) { if (!c.ai) continue; const p = lane(town, c.ai.line, c.ai.s, c.ai.d, c.ai.side), e = Math.hypot(p.x - world.ox - c.x, p.z - world.oz - c.z); n++; if (e > 3.2) far++; if (c.v < 0.3) still++; assert.ok(Number.isFinite(c.x + c.y + c.z + c.yaw)); } } assert.ok(far / n < 0.03, `off the lane ${(100 * far / n).toFixed(1)} %`); assert.ok(still / n < 0.35, `standing ${(100 * still / n).toFixed(1)} %`);
});
test('traffic brakes for somebody on the street or goes slowly round him, and lets him take the car', () => {
  const { world, m } = visit(0, 1), me = m.players[0]; run(m, 0.1); const c = m.cars.find(q => q.ai); assert.ok(c); const q = lane(town, c.ai.line, c.ai.s + c.ai.d * 14, c.ai.d), stay = { x: q.x - world.ox, z: q.z - world.oz }; if (c.ai.s + c.ai.d * 14 < c.ai.line.len && c.ai.s + c.ai.d * 14 > 0) { let gap = 9, fast = 0; for (let i = 0; i < 60 * 8; i++) { me.x = stay.x; me.z = stay.z; step(m, DT); const dx = me.x - c.x, dz = me.z - c.z, u = Math.sin(c.yaw), v = Math.cos(c.yaw), k = specOf(c), g = Math.max(Math.abs(dx * v - dz * u) - k.hx, Math.abs(dx * u + dz * v) - k.hz); gap = Math.min(gap, g); if (g < 1) fast = Math.max(fast, c.v); } assert.ok(gap > 0.2, 'it comes as near as ' + gap); assert.ok(fast < 5.5, 'and passes slowly: ' + fast); }
  assert.ok(enter(m, me, c)); run(m, 0.2, { mx: 0, mz: 0 }); assert.equal(c.ai, null); assert.equal(carOf(m, me), c);
});
test('one minute of driving with traffic is quick to work out', () => { const { m } = visit(0, 12), me = m.players[0]; enter(m, me, m.cars.find(c => c.kind === 'super')); const t = performance.now(); run(m, 60, { mx: 0.02, mz: 1 }); const ms = (performance.now() - t) / 3600; assert.ok(ms < 1.2, ms.toFixed(2) + ' ms a step'); });
test('it knows where one stands', () => { const { world } = visit(1), q = world.whereAt(0, 0); assert.ok(q.upazila && q.place); });
test('the name of a place stands there once', async () => {
  const { whereText } = await import('../src/sim/roam.js');
  assert.deepEqual(whereText({ street: null, place: 'ময়মনসিংহ', upazila: 'ময়মনসিংহ সদর' }), ['ময়মনসিংহ', '']);
  assert.deepEqual(whereText({ street: null, place: 'ফুলবাড়ীয়া'.normalize('NFC'), upazila: 'ফুলবাড়ীয়া'.replace('ড়', '\u09dc').replace('য়', '\u09df') }), ['ফুলবাড়ীয়া'.normalize('NFC'), '']);
  assert.deepEqual(whereText({ street: 'Baghmara Road', place: 'ময়মনসিংহ', upazila: 'ময়মনসিংহ সদর' }), ['Baghmara Road', 'ময়মনসিংহ']);
  assert.deepEqual(whereText({ street: null, place: 'ধানীখোলা', upazila: 'ত্রিশাল' }), ['ধানীখোলা', 'ত্রিশাল']);
  assert.deepEqual(whereText({ street: null, place: null, upazila: 'ত্রিশাল' }), ['ত্রিশাল', '']);
});
test('houses do not stand on the streets', () => {
  let on = 0, all = 0; for (const l of town.lines) { if (!/primary|secondary|tertiary|residential|unclassified|trunk/.test(l.kind)) continue; const [x, z] = l.pts; if (Math.hypot(x, z) > 9000) continue; for (let i = 0; i + 3 < l.pts.length; i += 2) { const dx = l.pts[i + 2] - l.pts[i], dz = l.pts[i + 3] - l.pts[i + 1], L = Math.hypot(dx, dz); for (let s = 0; s < L; s += 4) { all++; if (town.wall(l.pts[i] + (dx * s) / L, l.pts[i + 1] + (dz * s) / L, 1) <= 0.4) on++; } } }
  console.log(on, all); assert.ok(on / all < 0.00005, `${on} of ${all}`);
});
