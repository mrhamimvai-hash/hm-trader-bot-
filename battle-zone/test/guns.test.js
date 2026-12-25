import test from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three';
import { GUNS } from './guns.js'; import { WEAPONS, ITEMS } from '../src/sim/config.js'; import { gunGeo, makeGun, detail } from '../src/view/guns.js'; import { createMatch } from '../src/sim/match.js';
const LIST = { AK47: 'ar', M4A1: 'ar', M14: 'dm', M7: 'sr', UMP: 'smg', MP5: 'smg', SKORP: 'smg', MP40: 'smg', M1887: 'sg', M10: 'sg', M590: 'sg' };

test('the game has exactly the eleven chosen guns', () => { assert.deepEqual(Object.fromEntries(GUNS.map(k => [WEAPONS[k].name, WEAPONS[k].kind])), LIST); for (const k of GUNS) assert.equal(ITEMS[k], WEAPONS[k].name); });
test('no gun kills a fresh player with one body shot, and each needs a reasonable time', () => { for (const k of GUNS) { const w = WEAPONS[k], hit = w.dmg * w.pellets, n = Math.ceil(200 / hit), t = (n - 1) * 60 / w.rpm; assert.ok(hit < 200, `${k} ${hit}`); assert.ok(n <= w.mag, k); assert.ok(t > 0.35 && t < 1.3, `${k} kills in ${t.toFixed(2)} s`); } });
for (const id of GUNS) test(`${id}: the model fits the hands`, () => {
  const g = makeGun(id), { fore, muzzle } = g.userData, hi = gunGeo(id, 0), lo = gunGeo(id, 1); hi.computeBoundingBox(); const b = hi.boundingBox; assert.ok(lo.index.count < hi.index.count / 3);
  assert.ok(Math.abs(muzzle.z - b.min.z) < 0.012, 'the flash is at the end of the barrel'); assert.ok(b.max.z > 0.2 && b.max.z < 0.36, `stock ${b.max.z}`); assert.ok(b.max.x - b.min.x < 0.09);
  g.updateMatrixWorld(true); const m = new THREE.Mesh(hi, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = (o, d) => new THREE.Raycaster(new THREE.Vector3(...o), new THREE.Vector3(...d)).intersectObject(m);
  assert.ok([0.012, 0.02, 0.03].some(o => ray([1, muzzle.y, muzzle.z + o], [-1, 0, 0]).length >= 2), 'the barrel is where the shot leaves'); const under = ray([0, fore.y - 0.3, fore.z], [0, 1, 0]).map(h => h.point.y).filter(y => y > fore.y - 0.03); assert.ok(under.length && Math.abs(under[0] - fore.y) < 0.02, `left hand ${fore.y} under ${under[0]}`);
  assert.ok(ray([1, -0.03, 0.03], [-1, 0, 0]).length >= 2 || ray([1, -0.01, 0.07], [-1, 0, 0]).length >= 2, 'the right hand holds something'); detail(g, 1); assert.equal(g.geometry, lo); detail(g, 0); assert.equal(g.geometry, hi);
});
test('every gun can be found, the best one is rare, and the old ones are gone', () => { const n = {}; let all = 0; for (let s = 1; s < 9; s++) for (const l of createMatch({ mode: 'br', seed: s }).loot) { if (!ITEMS[l.item]) assert.fail(l.item); n[l.item] = (n[l.item] || 0) + 1; if (WEAPONS[l.item]) all++; } for (const k of GUNS) assert.ok(n[k] > 5, `${k} ${n[k]}`); assert.ok(n.m7 < all * 0.13); });
