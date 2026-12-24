import test from 'node:test'; import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js'; import { createMatch, step, NO_INPUT } from '../src/sim/match.js'; import { putCar } from '../src/sim/cars.js';
const w = createWorld('city'), DT = 1 / 60;
const free = (x, z, r = 0.35) => { const p = { x, y: w.height(x, z), z }; w.collide(p, r, 1.7); return Math.hypot(p.x - x, p.z - z) < 0.02; };

test('Mymensingh is 800 m wide with its eleven places on dry land', () => {
  assert.equal(w.half, 400); assert.equal(w.places.length, 11);
  for (const p of w.places) { assert.ok(w.height(p.x, p.z) > (p.id === 'bridge' ? -9 : 0.8), `${p.name} ${w.height(p.x, p.z)}`); assert.ok(p.spots.length >= 6, p.name); for (const s of p.spots) assert.ok(w.height(s.x, s.z) > 0.5 && free(s.x, s.z), p.name); }
});
test('the same map is built every time', () => { const b = createWorld('city'); assert.equal(b.obstacles.length, w.obstacles.length); assert.equal(b.height(31, -52), w.height(31, -52)); });
test('the Brahmaputra cuts the map and can be crossed on foot at the shoals', () => {
  for (const [x, z] of [[-50, -108], [160, 70], [-230, -172]]) assert.ok(w.height(x, z) < -2, `${x},${z} ${w.height(x, z)}`);
  for (const [x, z] of [[-300, -205], [246, 196]]) assert.ok(w.height(x, z) > -0.6, `${x},${z} ${w.height(x, z)}`);
});
test('people walk over the bridge, not into the river', () => {
  const [a, b] = w.bridge; for (let t = -0.15; t <= 1.15; t += 0.02) { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = w.groundAt(x, z, 6); assert.ok(y > 3.5 && y < 6, `${t} ${y}`); }
  assert.ok(w.height((a.x + b.x) / 2, (a.z + b.z) / 2) < -2);
});
test('a car drives over the bridge', () => {
  const m = createMatch({ mode: 'br', seed: 3, bots: 3, map: 'city' }), [a, b] = w.bridge, me = m.players[0]; m.phase = 'live'; m.plane = null; m.zone.wait = 999; for (const c of m.cars) m.world.remove(c.obs); m.cars = []; m.players.forEach(p => { p.state = 'ground'; p.idle = true; p.x = -300; p.z = 100 + p.id * 3; });
  const l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l, c = putCar(m, a.x - ux * 14, a.z - uz * 14, Math.atan2(-ux, -uz)); c.seats[0] = 0; me.state = 'car'; let low = 9;
  for (let t = 0; t < 8; t += DT) { step(m, DT, { ...NO_INPUT, mz: 1 }); low = Math.min(low, c.y); if ((c.x - b.x) * ux + (c.z - b.z) * uz > 6) break; } assert.ok((c.x - b.x) * ux + (c.z - b.z) * uz > 5, `stopped at ${c.x},${c.z}`); assert.ok(low > 3.5, `${low}`); assert.ok(c.hp > 800);
});
test('roads are free of houses and trees, and dry', () => { for (const l of w.lines) for (const [x, z] of l.pts) { if (Math.abs(x) > 390 || Math.abs(z) > 390) continue; const y = w.floor(x, z, 6); assert.ok(y > 1, `${l.kind} ${x},${z}: ${y}`); if (l.kind !== 'rail') { const p = { x, y, z }; w.collide(p, 1.1, 1.5); assert.ok(Math.hypot(p.x - x, p.z - z) < 0.02, `${l.kind} blocked at ${x},${z}`); } } });
test('every house can be entered through its door and stands on flat ground', () => {
  assert.ok(w.houses.length > 110, `${w.houses.length}`);
  for (const h of w.houses) {
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const q = h.at(a * h.hx, b * h.hz); assert.ok(Math.abs(w.height(q.x, q.z) - h.y) < 0.06, `${h.style} ${h.x},${h.z}: ${w.height(q.x, q.z) - h.y}`); }
    const p = { x: h.door.x, y: h.y, z: h.door.z }, to = h.at(h.door.lx || 0, h.hz - 1.2); for (let i = 0; i < 40; i++) { p.x += (to.x - h.door.x) / 40; p.z += (to.z - h.door.z) / 40; w.collide(p, 0.35, 1.7); } assert.ok(Math.hypot(p.x - to.x, p.z - to.z) < 0.5, `${h.style} ${h.x},${h.z}`);
  }
});
test('houses do not stand in each other', () => { for (const a of w.houses) for (const b of w.houses) if (a !== b) { const dx = b.x - a.x, dz = b.z - a.z; if (Math.hypot(dx, dz) > 40) continue; const c = Math.cos(b.rot), s = Math.sin(b.rot), lx = dx * c - dz * s, lz = dx * s + dz * c; assert.ok(Math.abs(lx) > b.hx || Math.abs(lz) > b.hz, `${a.style} in ${b.style} at ${a.x},${a.z}`); } });
test('some city roofs can be reached by outside stairs', () => {
  const up = w.houses.filter(h => h.steps); assert.ok(up.length >= 8, `${up.length}`);
  for (const h of up) { const p = { ...h.steps[0], y: h.y }; for (const q of h.steps.slice(1)) { const n = 60, dx = (q.x - p.x) / n, dz = (q.z - p.z) / n; for (let i = 0; i < n; i++) { p.x += dx; p.z += dz; w.collide(p, 0.35, 1.7); p.y = w.groundAt(p.x, p.z, p.y); } } assert.ok(Math.abs(p.y - h.y - h.top) < 0.1, `${h.x},${h.z}: ${p.y - h.y} of ${h.top}`); }
});
test('loot lies on dry free ground, more of it in the red places', () => {
  assert.ok(w.lootSpots.length > 300, `${w.lootSpots.length}`); for (const s of w.lootSpots) { assert.ok(s.y > 0.3); assert.ok(free(s.x, s.z, 0.3), `${s.x},${s.z}`); }
  const near = id => { const p = w.places.find(q => q.id === id); return w.lootSpots.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < p.r).length; }; assert.ok(near('city') > near('gouri') && near('mukta') > near('river'));
});
test('woods are dense in Bhaluka and the Garo hills', () => { const trees = w.obstacles.filter(o => o.kind === 'tree'); assert.ok(trees.length > 1100, `${trees.length}`); const n = (x, z) => trees.filter(o => Math.hypot(o.x - x, o.z - z) < 60).length; assert.ok(n(-70, 330) > 40, `${n(-70, 330)}`); assert.ok(n(-150, -330) > 25, `${n(-150, -330)}`); assert.ok(n(-70, -8) < 40); });
test('nobody leaves the map, and the whole map is open', () => { const p = { x: 900, z: -900 }; w.keep(p); assert.ok(p.x <= 395 && p.z >= -395); const q = { x: 385, z: 385 }; w.keep(q); assert.deepEqual(q, { x: 385, z: 385 }); });
test('all five vehicles stand in the city, plenty of them', () => { const m = createMatch({ mode: 'br', seed: 5, bots: 19, squad: 4, map: 'city' }); assert.ok(m.cars.length >= 12, `${m.cars.length}`); assert.equal(new Set(m.cars.map(c => c.kind)).size, 5); });
test('the training field is open', () => { const f = w.field; for (let x = -18; x <= 24; x += 2) for (let z = -15; z <= 18; z += 2) assert.ok(free(f.x + x, f.z + z, 0.6), `${x},${z}`); });
test('bots find the way out of a courtyard and around blocks', async () => { const { makeNav } = await import('../src/sim/nav.js'), nav = makeNav(w); for (const [a, b] of [[{ x: -300, z: 40 }, { x: -300, z: -30 }], [{ x: -128, z: 30 }, { x: -60, z: -45 }], [{ x: -140, z: -20 }, { x: 0, z: 40 }]]) { let p = a; for (let i = 0; i < 6 && Math.hypot(p.x - b.x, p.z - b.z) > 2; i++) { const way = nav.path(p, b); assert.ok(way.length); for (const q of way) { assert.ok(nav.open(p, q) || nav.shut[nav.cell(p.x, p.z)]); p = q; } } assert.ok(Math.hypot(p.x - b.x, p.z - b.z) < 2, `${p.x},${p.z}`); } });

test('a map can be used again: what a match put on it is gone in the next one', () => {
  const w = createWorld('city'), n = w.obstacles.length, a = createMatch({ world: w, seed: 3 }); assert.ok(a.world === w, 'the given map is used'); a.world.add({ type: 'box', x: 0, z: 0, hx: 1, hz: 1, y0: 0, y1: 90, rot: 0, kind: 'cover' }); assert.ok(w.obstacles.length > n);
  const cars = a.cars.length, b = createMatch({ world: w, seed: 3 }); assert.equal(w.obstacles.length, n + b.cars.length); assert.equal(b.cars.length, cars); assert.ok(w.groundAt(0, 0, 95) < 80);
});
