import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.js';
import { groves, Birdsong } from '../src/ui/birds.js';

const tree = (x, z) => ({ kind: 'tree', x, z }), wood = { obstacles: Array.from({ length: 12 }, (_, i) => tree(100 + (i % 4) * 5, 100 + Math.floor(i / 4) * 5)) };

test('birds are heard where trees stand close together, not in the open', () => {
  const g = groves(wood); assert.ok(g(107, 105) > 0.8); assert.ok(g(-100, -100) < 0.05);
  let last = 2; for (let x = 107; x < 190; x += 5) { const v = g(x, 105); assert.ok(v <= last + 1e-9 && v >= 0 && v <= 1); last = v; }
});

test('a lone tree has only a little song, and houses or rocks have none', () => {
  const one = groves({ obstacles: [tree(0, 0)] })(0, 0); assert.ok(one > 0.05 && one < 0.5);
  assert.equal(groves({ obstacles: [{ kind: 'rock', x: 0, z: 0 }] })(0, 0), 0);
});

test('the real map has loud woods and quiet open places', () => {
  const w = createWorld(7), g = groves(w), v = w.obstacles.filter(o => o.kind === 'tree').map(o => g(o.x, o.z));
  assert.ok(Math.max(...v) > 0.8); let quiet = 0; for (let x = -200; x <= 200; x += 20) for (let z = -200; z <= 200; z += 20) if (g(x, z) < 0.3) quiet++; assert.ok(quiet > 60, String(quiet));
});

const at = (o = {}) => ({ x: 107, z: 105, up: 0, car: false, on: true, ...o }), run = (b, s, o) => { let v; for (let i = 0; i < s * 20; i++) v = b.step(0.05, at(o)); return v; };
test('a gunshot nearby silences the birds, then they slowly sing again', () => {
  const b = new Birdsong(wood), calm = run(b, 8); assert.ok(calm > 0.5); b.scare(20); assert.ok(run(b, 1.5) < calm * 0.15); assert.ok(run(b, 3) < calm * 0.15, 'still afraid'); assert.ok(run(b, 25) > calm * 0.9, 'back again');
});
test('a far shot does not matter', () => { const b = new Birdsong(wood), calm = run(b, 8); b.scare(150); assert.ok(run(b, 1) > calm * 0.95); });
test('high in the air, in a car or outside a match the song fades', () => {
  const calm = run(new Birdsong(wood), 8); assert.ok(run(new Birdsong(wood), 8, { up: 90 }) < 0.02); assert.ok(run(new Birdsong(wood), 8, { car: true }) < calm * 0.5); assert.equal(run(new Birdsong(wood), 8, { on: false }), 0);
});
test('the level never jumps, so it can not click', () => { const b = new Birdsong(wood); let last = 0; for (let i = 0; i < 400; i++) { if (i === 200) b.scare(5); const v = b.step(0.05, at()); assert.ok(Math.abs(v - last) < 0.12); last = v; } });
