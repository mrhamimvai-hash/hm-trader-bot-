import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { HEADS, Head } from '../src/view/heads.js'; import { readHuman, readRig, makeHuman } from '../src/view/humans.js';
const bin = n => { const b = fs.readFileSync(`public/humans/${n}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, rig = readRig(bin('rig'));
const person = who => { const h = readHuman(bin(who)), o = makeHuman(h, rig, new THREE.MeshBasicMaterial()); return { ...o, head: new Head(who, new THREE.Texture(), o.mesh, o.bones) }; };
for (const who of ['neel', 'shuvro']) {
  test(`${who}: every side of the head is shown by the photograph taken from that side`, () => {
    const o = person(who); for (let i = 0; i < 72; i += 9) { const a = i * Math.PI / 36; o.root.rotation.y = 1.1; o.root.updateMatrixWorld(true); assert.equal(o.head.place(new THREE.Vector3(-Math.sin(a) * 4, 1.6, Math.cos(a) * 4).applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.1)), true); assert.equal(o.head.view, i); }
  });
  test(`${who}: the photograph sits on the head, wherever the body leans`, () => {
    const o = person(who); o.root.position.set(5, 2, -3); o.root.rotation.set(0.4, 0.7, 0.1, 'YXZ'); o.root.updateMatrixWorld(true); const eye = new THREE.Vector3(5, 4, 1); o.head.place(eye); const at = HEADS[who].at, c = new THREE.Vector3().setFromMatrixPosition(o.bones.Head.matrixWorld).add(new THREE.Vector3(...at).applyQuaternion(o.root.quaternion));
    const seen = o.head.mesh.position.clone().sub(eye).normalize(); assert.ok(seen.angleTo(c.sub(eye).normalize()) < 0.002, 'on the line from the eye to the head'); assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(o.head.mesh.quaternion).angleTo(new THREE.Vector3(0, 1, 0).applyQuaternion(o.root.quaternion)) < 0.5, 'leans with him');
  });
  test(`${who}: from straight above or below, where there is no photograph, the solid head is seen`, () => { const o = person(who); assert.equal(o.head.place(new THREE.Vector3(0.3, 5, 0.3)), false); assert.equal(o.head.mesh.visible, false); assert.equal(o.head.place(new THREE.Vector3(0, 2.4, 3)), true); assert.equal(o.head.mesh.visible, true); });
}
