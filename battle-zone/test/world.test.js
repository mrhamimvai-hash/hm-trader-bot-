import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, HALF } from '../src/sim/world.js';

const w = createWorld(7);

test('the same seed always builds the same map', () => {
  const b = createWorld(7);
  assert.equal(b.obstacles.length, w.obstacles.length);
  assert.equal(b.height(31, -52), w.height(31, -52));
  assert.notEqual(createWorld(8).height(31, -52), w.height(31, -52));
});

test('the map is an island: land in the middle, sea at the edge', () => {
  assert.ok(w.height(0, 0) > 1);
  for (let a = 0; a < 6.28; a += 0.3) assert.ok(w.height(Math.cos(a) * (HALF - 3), Math.sin(a) * (HALF - 3)) < 0);
});

test('every named place is on dry land and has houses near it', () => {
  assert.ok(w.places.length >= 5);
  for (const p of w.places) {
    assert.ok(w.height(p.x, p.z) > 0.5, p.name);
    assert.ok(w.houses.some(h => Math.hypot(h.x - p.x, h.z - p.z) < 40), p.name);
  }
});

test('ground under a house is flat', () => {
  for (const h of w.houses) for (const [dx, dz] of [[3, 0], [-3, 0], [0, 2.5], [0, -2.5]])
    assert.ok(Math.abs(w.height(h.x + dx, h.z + dz) - h.y) < 0.05);
});

test('a ray hits a rotated wall and reports the distance', () => {
  const t = createWorld(7, { empty: true });
  t.add({ type: 'box', x: 0, z: -10, hx: 2, hz: 0.2, y0: 50, y1: 54, rot: Math.PI / 4, kind: 'wall' });
  const h = t.raycast(0, 52, 0, 0, 0, -1, 100);
  assert.equal(h.obs.kind, 'wall');
  assert.ok(Math.abs(h.t - (10 - 0.2 * Math.SQRT2)) < 0.01);
  assert.equal(t.raycast(5, 52, 0, 0, 0, -1, 100).obs, undefined);
});

test('a ray hits a tree trunk and passes above it', () => {
  const t = createWorld(7, { empty: true });
  t.add({ type: 'cyl', x: 0, z: -10, r: 0.5, y0: 50, y1: 54, kind: 'tree' });
  assert.ok(Math.abs(t.raycast(0, 52, 0, 0, 0, -1, 100).t - 9.5) < 0.01);
  assert.ok(!t.raycast(0, 55, 0, 0, 0, -1, 100).obs);
});

test('a ray pointing down hits the ground at the right height', () => {
  const h = w.raycast(100, 80, 5, 0, -1, 0, 200);
  assert.ok(h.t < 80);
  const t = createWorld(7, { empty: true }), g = t.raycast(10, 80, 5, 0, -1, 0, 200);
  assert.ok(Math.abs(80 - g.t - t.height(10, 5)) < 0.05);
});

test('collision pushes a person out of a wall', () => {
  const t = createWorld(7, { empty: true }), y = t.height(0, 0);
  t.add({ type: 'box', x: 0, z: 0, hx: 2, hz: 0.2, y0: y - 1, y1: y + 3, rot: 0.6, kind: 'wall' });
  const p = { x: 0.05, y, z: 0.1 };
  t.collide(p, 0.35, 1.7);
  assert.ok(Math.hypot(p.x, p.z) > 0.5);
});

test('a person can stand on top of a crate', () => {
  const t = createWorld(7, { empty: true }), y = t.height(0, 0);
  t.add({ type: 'box', x: 0, z: 0, hx: 1, hz: 1, y0: y - 1, y1: y + 1.2, rot: 0, kind: 'crate' });
  assert.equal(t.groundAt(0, 0, y + 1.3), y + 1.2);
  assert.equal(t.groundAt(0, 0, y), y);
});

test('removed obstacles no longer block', () => {
  const t = createWorld(7, { empty: true });
  const o = t.add({ type: 'cyl', x: 0, z: -10, r: 0.5, y0: 50, y1: 54, kind: 'tree' });
  t.remove(o);
  assert.ok(!t.raycast(0, 52, 0, 0, 0, -1, 100).obs);
});

test('every house can be entered through its door', () => {
  for (const h of w.houses) {
    const p = { x: h.door.x, y: h.y, z: h.door.z };
    for (let i = 0; i < 40; i++) { p.x += (h.x - h.door.x) / 40; p.z += (h.z - h.door.z) / 40; w.collide(p, 0.35, 1.7); }
    assert.ok(Math.hypot(p.x - h.x, p.z - h.z) < 0.6, `house at ${h.x},${h.z}`);
  }
});

test('loot never spawns inside a wall or in the sea', () => {
  assert.ok(w.lootSpots.length > 90);
  for (const s of w.lootSpots) {
    const p = { x: s.x, y: s.y, z: s.z }; w.collide(p, 0.3, 1.5);
    assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 0.02);
    assert.ok(s.y > 0.3);
  }
});
