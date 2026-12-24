import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { readHuman, readRig, makeHuman, makeClips } from '../src/view/humans.js'; import { Gait } from '../src/view/gait.js';
const bin = n => { const b = fs.readFileSync(new URL(`../public/humans/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const rig = readRig(bin('rig')), men = Object.fromEntries(['neel', 'shuvro'].map(n => [n, readHuman(bin(n))])), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), DT = 1 / 60;
const at = (o, n) => new THREE.Vector3().setFromMatrixPosition(o.bones[n].matrixWorld);
/** moves a person for some seconds and reports every frame after the first one */
function go({ who = 'neel', speed = 0, to = 0, yaw = 0, fight = false, crouch = false, time = 3, warm = 1, each = () => {}, set = () => {}, ground }) {
  const human = men[who], o = makeHuman(human, rig, new THREE.MeshBasicMaterial()), g = new Gait(o.root, o.bones, makeClips(human, rig)), p = { x: 0, y: 0, z: 0, vx: -Math.sin(to) * speed, vy: 0, vz: -Math.cos(to) * speed, yaw, grounded: true, crouch };
  for (let t = 0; t < time; t += DT) { set(p, t); p.x += p.vx * DT; p.z += p.vz * DT; if (ground) p.y = ground(p.x, p.z); g.update(p, p, { fight, still: 'Idle_Gun', near: true, ground }, DT); o.root.updateMatrixWorld(true); if (t >= warm) each(o, g, p, t); } return { o, g, p };
}
/** how fast the ball of the foot slides over the ground while it carries the body, in m/s */
function slide(opt) {
  const all = { L: [], R: [] }, v = []; go({ ...opt, each(o) { for (const s of 'LR') all[s].push(at(o, 'PT' + s)); } });
  for (const s of 'LR') { const low = Math.min(...all[s].map(q => q.y)) + 0.015; all[s].forEach((q, i) => { const was = all[s][i - 1]; if (was && q.y < low && was.y < low) v.push(Math.hypot(q.x - was.x, q.z - was.z) / DT); }); } assert.ok(v.length > 20, 'the feet touch the ground'); return v.reduce((a, c) => a + c) / v.length;
}
for (const who of ['neel', 'shuvro']) for (const [name, o] of Object.entries({ walk: { speed: 1.4 }, jog: { speed: 3.3 }, run: { speed: 5.2 }, sprint: { speed: 6.6 }, 'fight forward': { speed: 4.6, fight: true }, 'fight left': { speed: 4.2, fight: true, to: 1.57 }, 'fight right': { speed: 4.2, fight: true, to: -1.57 }, 'fight back': { speed: 3.4, fight: true, to: Math.PI }, 'fight diagonal back': { speed: 3.4, fight: true, to: 2.4 }, 'crouched walk': { speed: 2.6, crouch: true } }))
  test(`${who}: the feet stay where they step: ${name}`, () => { const v = slide({ ...o, who }); assert.ok(v < 0.35, `slides at ${v.toFixed(2)} m/s`); });
test('steps come as often as they should: real at a walk, quick and light at full speed', () => { for (const [speed, lo, hi] of [[1.4, 1.5, 2.2], [3.3, 2.3, 3.2], [6.6, 3.5, 4.2]]) { const { g } = go({ speed, time: 4 }), n = g.steps / 4; assert.ok(n > lo && n < hi, `${speed} m/s: ${n.toFixed(2)} steps a second`); } });
test('running free, the whole body turns to where it goes', () => { const { o } = go({ speed: 6, to: 2, yaw: 0 }), f = new THREE.Vector3(0, 0, 1).applyQuaternion(o.root.quaternion); assert.ok(Math.abs(wrap(Math.atan2(-f.x, -f.z) - 2)) < 0.12); });
test('in a fight the chest stays on the target whatever way the legs go', () => { for (const to of [0, 0.8, 1.57, 2.5, 3.14, -1.57]) { const e = []; go({ speed: 4, to, yaw: 0.6, fight: true, set: () => {}, each: (o, g) => e.push(Math.abs(wrap(g.chestYaw() - g.chestGoal))) }); assert.ok(Math.max(...e) < 0.25, `${to}: ${Math.max(...e).toFixed(2)}`); } });
test('no bone ever jumps', () => {
  let was, worst = 0; go({ speed: 5, fight: true, time: 6, set(p, t) { const a = Math.floor(t) * 1.3, v = t > 5 ? 0 : 4.5; const k = DT * 12; p.vx += (-Math.sin(a) * v - p.vx) * k; p.vz += (-Math.cos(a) * v - p.vz) * k; }, each(o, g, p) { const q = ['FootL', 'FootR', 'Head', 'LowerLegL', 'LowerLegR'].map(n => at(o, n).sub(new THREE.Vector3(p.x, p.y, p.z))); if (was) q.forEach((x, i) => { worst = Math.max(worst, x.distanceTo(was[i])); }); was = q; } });
  assert.ok(worst < 0.3, `a bone moved ${worst.toFixed(2)} m in one frame`);
});
test('a jump lifts the feet, a landing bends the knees', () => {
  let up = 0, low = 9, stand = 0; go({ speed: 4, time: 3, warm: 0.5, set(p, t) { if (t < 0.8) return; if (!p.hop) { p.hop = true; p.grounded = false; p.vy = 7; } if (!p.grounded) { p.vy -= 20 * DT; p.y += p.vy * DT; if (p.y <= 0) { p.y = 0; p.vy = 0; p.grounded = true; p.landed = t; } } }, each(o, g, p, t) { const h = at(o, 'Body').y - p.y; if (t < 0.8) stand = Math.max(stand, h); if (!p.grounded) up = Math.max(up, at(o, 'FootL').y - p.y, at(o, 'FootR').y - p.y); if (p.landed && t - p.landed < 0.3) low = Math.min(low, h); } });
  assert.ok(up > 0.25, `feet ${up.toFixed(2)}`); assert.ok(low < stand - 0.08, `hips ${low.toFixed(2)} of ${stand.toFixed(2)}`);
});
test('on a slope both feet stand on the ground', () => { const ground = (x, z) => x * 0.3; go({ speed: 0, yaw: 0, ground, each(o, g) { for (const s of 'LR') { const q = at(o, 'Foot' + s); assert.ok(Math.abs(q.y - ground(q.x) - g.sole[s]) < 0.05, `${s} ${(q.y - ground(q.x)).toFixed(2)}`); } } }); });
const pose = (o, extra) => { let r; go({ ...o, time: 2, warm: 1.9, set: p => Object.assign(p, extra), each: q => { r = {}; for (const n of ['Body', 'Head', 'FootL', 'FootR', 'LowerLegL', 'LowerLegR']) r[n] = at(q, n); } }); return r; };
test('sitting is on one knee', () => { const r = pose({ crouch: true }); assert.ok(r.LowerLegR.y < 0.25, `right knee ${r.LowerLegR.y}`); assert.ok(r.LowerLegL.y > 0.35, `left knee ${r.LowerLegL.y}`); assert.ok(r.Body.y < 0.6); assert.ok(r.FootR.z > r.FootL.z + 0.35); });
test('lying down is flat on the ground with the legs behind', () => { const r = pose({}, { crouch: true, prone: true, lie: 1, lay: 0 }); assert.ok(r.Body.y < 0.25 && r.Head.y < 0.6 && r.Head.y > 0.2, `${r.Body.y} ${r.Head.y}`); assert.ok(r.Head.z < -0.2 && r.FootL.z > 0.8 && r.FootR.z > 0.8, `${r.Head.z} ${r.FootL.z} ${r.FootR.z}`); });
test('at full speed the heel comes up behind to the height of the knee, not higher', () => { let top = 0; go({ speed: 6.6, each(o, g, p) { for (const s of 'LR') top = Math.max(top, at(o, 'Foot' + s).y - p.y); } }); assert.ok(top > 0.4 && top < 0.6, top.toFixed(2)); });
