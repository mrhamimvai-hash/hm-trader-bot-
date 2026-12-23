// Samples the standing clips of tools/src/adventurer.glb (Quaternius, CC0) and the walking, running and jumping
// recordings of tools/moves.mjs into public/humans/rig.bin, as rotations for the skeleton in tools/humans.py. Run: node tools/rig.mjs
import fs from 'node:fs'; import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; import { moves } from './moves.mjs';
globalThis.self = globalThis; const root = new URL('..', import.meta.url).pathname, b = fs.readFileSync(root + 'tools/src/adventurer.glb');
const g = await new Promise((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', ok, no));
const h = fs.readFileSync(root + 'public/humans/rudra.bin'), names = JSON.parse(h.subarray(8, 8 + h.readUInt32LE(4))).bones.map(q => q[0]), parent = Object.fromEntries(JSON.parse(h.subarray(8, 8 + h.readUInt32LE(4))).bones.map(q => [q[0], q[1]]));
const bones = {}, bind = {}; let sk; g.scene.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh && (!sk || o.skeleton.bones.length > sk.bones.length)) sk = o.skeleton; });
// the rest pose is stored z-up and in its own size, and `PT` is the knee pole of the foot rig, not the toes: turn it, size it, and let the toes follow the foot
const UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); sk.bones.forEach((o, i) => { sk.boneInverses[i].clone().invert().decompose(p, q, s); bind[o.name] = { p: p.applyQuaternion(UP).toArray(), q: q.premultiply(UP).toArray() }; });
g.scene.updateMatrixWorld(true); const wp = n => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld), bp = n => new THREE.Vector3(...bind[n].p), size = wp('Chest').distanceTo(wp('Head')) / bp('Chest').distanceTo(bp('Head')); for (const n in bind) bind[n].p = bind[n].p.map(x => x * size); for (const S of 'LR') bind['PT' + S] = bind['Foot' + S];
const kid = { Body: 'Hips', Hips: 'Abdomen', Abdomen: 'Torso', Torso: 'Chest', Chest: 'Neck', Neck: 'Head' }; for (const S of 'LR') { Object.assign(kid, { ['Shoulder' + S]: 'UpperArm' + S, ['UpperArm' + S]: 'LowerArm' + S, ['LowerArm' + S]: 'Wrist' + S, ['Wrist' + S]: 'Middle2' + S, ['UpperLeg' + S]: 'LowerLeg' + S, ['LowerLeg' + S]: 'Foot' + S}); for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (let i = 1; i < 4; i++) if (names.includes(f + (i + 1) + S)) kid[f + i + S] = f + (i + 1) + S; }
const dir = n => { if (kid[n]) return p.fromArray(bind[kid[n]].p).sub(s.fromArray(bind[n].p)).normalize().toArray(); return p.set(0, 1, 0).applyQuaternion(q.fromArray(bind[n].q)).toArray(); };
const across = Object.fromEntries([...'LR'].map(S => [S, p.fromArray(bind['Index2' + S].p).sub(s.fromArray(bind['Pinky2' + S].p)).normalize().toArray()]));
const R4 = a => a.map(x => +x.toFixed(5)), meta = { names, across, bind: names.map(n => ({ d: R4(dir(n)), q: R4(bind[n].q) })), hip: bp('UpperLegL').distanceTo(bp('LowerLegL')) + bp('LowerLegL').distanceTo(bp('FootL')), clips: [], fps: 24 };
const KEEP = ['Death', 'HitRecieve', 'Idle_Gun', 'Idle_Neutral', 'Punch_Right'], mix = new THREE.AnimationMixer(g.scene), data = [];
for (const c of g.animations) {
  const n = c.name.split('|').pop(); if (!KEEP.includes(n)) continue; mix.stopAllAction(); const a = mix.clipAction(c); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); const N = Math.max(2, Math.round(c.duration * meta.fps) + 1); meta.clips.push({ name: n, frames: N, duration: c.duration, at: data.length });
  for (let f = 0; f < N; f++) {
    a.time = Math.min(c.duration, (f / (N - 1)) * c.duration); a.paused = false; a.enabled = true; mix.update(0); g.scene.updateMatrixWorld(true); const W = {};
    for (const b of names) { const w = new THREE.Quaternion(); bones[b].matrixWorld.decompose(p, w, s); W[b] = w; if (b === 'Body') var body = p.clone().sub(q0(bind.Body.p)); }
    for (const S of 'LR') W['PT' + S] = W['Foot' + S];
    data.push(...body.toArray().map(x => Math.round(x * 8000))); for (const b of names) { const l = parent[b] ? W[parent[b]].clone().invert().multiply(W[b]) : W[b].clone(); data.push(...l.normalize().toArray().map(x => Math.round(x * 32767))); }
  }
}
const calm = meta.clips.find(c => c.name === 'Idle_Neutral').at, fingers = names.map((_, i) => new THREE.Quaternion(...data.slice(calm + 3 + i * 4, calm + 7 + i * 4)).normalize());
for (const c of moves(root + 'tools/src/mocap', { names, parent, bind: meta.bind, across, hip: meta.hip, fingers })) { meta.clips.push({ name: c.name, frames: c.rows.length, duration: +c.duration.toFixed(4), at: data.length, stride: c.stride }); for (const r of c.rows) data.push(...r.slice(0, 3).map(x => Math.round(x * 8000)), ...r.slice(3).map(x => Math.round(x * 32767))); }
function q0(a) { return new THREE.Vector3(...a); }
// the scene may be scaled: sizes above are relative to the hip height
let j = JSON.stringify(meta); while (Buffer.byteLength(j) % 4) j += ' '; const head = Buffer.alloc(8); head.write('DWR1'); head.writeUInt32LE(Buffer.byteLength(j), 4); fs.writeFileSync(root + 'public/humans/rig.bin', Buffer.concat([head, Buffer.from(j), Buffer.from(new Int16Array(data).buffer)]));
console.log(meta.clips.map(c => c.name + ':' + c.frames).join(' '), 'hip', meta.hip.toFixed(3), 'L x', bind.UpperArmL.p[0].toFixed(3), 'foot z', dir('FootL').map(x => x.toFixed(2)), (data.length * 2 / 1024 | 0) + ' KB');
