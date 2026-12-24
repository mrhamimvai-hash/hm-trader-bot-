import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { readHuman, readRig, makeHuman, makeClips } from '../src/view/humans.js'; import { Gait } from '../src/view/gait.js';
const bin = n => { const b = fs.readFileSync(new URL(`../public/humans/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const rig = readRig(bin('rig')), human = readHuman(bin('rudra')), DT = 1 / 60, at = (o, n) => new THREE.Vector3().setFromMatrixPosition(o.bones[n].matrixWorld);
/** `run` seconds of running, then standing; tells about every frame of standing */
function stand(run, time, each) {
  const o = makeHuman(human, rig, new THREE.MeshBasicMaterial()), g = new Gait(o.root, o.bones, makeClips(human, rig)), p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true };
  for (let t = -run; t < time; t += DT) { p.vz = t < 0 ? -6 : 0; p.z += p.vz * DT; g.update(p, p, { fight: true, still: 'Idle_Gun', near: true }, DT); o.root.updateMatrixWorld(true); if (t >= 0) each(o, t); }
}
test('someone who stands, stands still: nothing sways, also after a run', () => { // asked for: no weight going from leg to leg, no breath that lifts the body
  for (const run of [0, 6]) { const l = {}; stand(run, 8, (o, t) => { if (t > 1.5) for (const n of ['Body', 'Chest', 'Head', 'WristL', 'WristR', 'FootL', 'FootR']) (l[n] ||= []).push(at(o, n)); }); for (const n in l) { const far = Math.max(...l[n].map(q => q.distanceTo(l[n][0]))); assert.ok(far < (/Wrist/.test(n) ? 0.03 : 0.004), `${n} moves ${(far * 1000).toFixed(1)} mm`); } }
});
