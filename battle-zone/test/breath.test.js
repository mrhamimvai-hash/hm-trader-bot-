import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { readHuman, readRig, makeHuman, makeClips } from '../src/view/humans.js'; import { Gait } from '../src/view/gait.js';
const bin = n => { const b = fs.readFileSync(new URL(`../public/humans/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const rig = readRig(bin('rig')), human = readHuman(bin('rudra')), DT = 1 / 60, at = (o, n) => new THREE.Vector3().setFromMatrixPosition(o.bones[n].matrixWorld);
/** `run` seconds of running, then standing; tells about every frame of standing */
function stand(run, time, each) {
  const o = makeHuman(human, rig, new THREE.MeshBasicMaterial()), g = new Gait(o.root, o.bones, makeClips(human, rig)), p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true };
  for (let t = -run; t < time; t += DT) { p.vz = t < 0 ? -6 : 0; p.z += p.vz * DT; g.update(p, p, { fight: true, still: 'Idle_Gun', near: true }, DT); o.root.updateMatrixWorld(true); if (t >= 0) each(o, t); }
}
const breaths = run => { let was = 0, up = false, n = 0; stand(run, 12, o => { const s = o.bones.Chest.scale.x; if (s > was + 1e-6 && !up) { up = true; n++; } if (s < was - 1e-6) up = false; was = s; }); return n; };
test('the chest fills and empties while standing', () => { const n = breaths(0); assert.ok(n >= 2 && n <= 5, `${n} breaths in 12 s`); });
test('after a run the breath comes faster', () => { const calm = breaths(0), tired = breaths(9); assert.ok(tired >= calm + 2, `${tired} against ${calm}`); });
test('only the chest grows: arms and head keep their size', () => { stand(0, 4, o => { for (const n of ['Neck', 'ShoulderL', 'ShoulderR']) { const s = o.bones[n].getWorldScale(new THREE.Vector3()); assert.ok(Math.abs(s.x - 1) < 1e-4, `${n} ${s.x}`); } }); });
test('the weight goes from leg to leg and the feet stay', () => {
  const hip = [], foot = []; stand(0, 14, (o, t) => { if (t > 1) { hip.push(at(o, 'Body').x); foot.push(at(o, 'FootL')); } });
  const w = Math.max(...hip) - Math.min(...hip); assert.ok(w > 0.015 && w < 0.09, `hips ${w.toFixed(3)} m`); assert.ok(Math.max(...foot.map(q => q.distanceTo(foot[0]))) < 0.02, 'a foot slides');
});
