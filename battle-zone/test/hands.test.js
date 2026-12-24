import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { readHuman, readRig } from '../src/view/humans.js'; import { Actors } from '../src/view/actors.js';
const bin = n => { const b = fs.readFileSync(new URL(`../public/humans/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, rig = readRig(bin('rig'));
const man = (who, over) => { const a = new Actors(new THREE.Scene(), { [who]: { mesh: readHuman(bin(who)), rig, material: new THREE.MeshBasicMaterial() } }).make(who), p = { id: 0, alive: true, state: 'ground', weapons: [{ id: 'ar' }, { id: 'sg' }], cur: 2, lastShot: -9, reloadT: 0, healT: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, grounded: true, ...over }; for (let i = 0; i < 60; i++) { p.z += p.vz / 60; a.update(p, p, 1 / 60, i / 60, { ground: () => 0 }); } a.root.updateMatrixWorld(true); return { a, at: n => new THREE.Vector3().setFromMatrixPosition(a.bones[n].matrixWorld) }; };
for (const who of ['rudra', 'maya', 'shuvro', 'neel']) {
  test(`${who}: the fingers bend towards the palm, not backwards`, () => { const { at } = man(who); for (const [s, q] of [['L', -1], ['R', 1]]) for (const f of ['Index', 'Middle', 'Ring']) { const out = (at(f + 3 + s).x - at('Wrist' + s).x) * q; assert.ok(out < 0.02, `${f}${s} ${out.toFixed(3)} m away from the body`); } });
  test(`${who}: a runner's hands are fists`, () => { const { at } = man(who, { vz: -6.6 }); for (const s of ['L', 'R']) assert.ok(at('Middle3' + s).distanceTo(at('Wrist' + s)) < 0.11); });
}
test('the guns that are not in the hands hang on the back', () => {
  const back = a => (a.backs || []).filter(Boolean); assert.equal(back(man('rudra').a).length, 2); assert.equal(back(man('rudra', { cur: 0 }).a).length, 1); assert.equal(back(man('rudra', { alive: false }).a).length, 0);
  const { a, at } = man('rudra', { vz: -6.6 }); for (const g of back(a)) { const d = g.position.clone().sub(at('Chest')); assert.ok(d.z > 0.1 && d.z < 0.55, `${d.z}`); }
});
