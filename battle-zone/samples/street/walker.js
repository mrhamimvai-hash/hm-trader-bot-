// People of the street: an unhurried walk, standing about, and sitting in a rickshaw or an auto.
// The walk is laid out after measurements of how grown people walk: 60 % of a double step a foot carries, it comes down on the heel and leaves over the toes.
import * as THREE from 'three';
import { reach, spin, hand } from '../../src/view/gait.js';
import { makeHuman } from '../../src/view/humans.js';

const V = () => new THREE.Vector3(), DEG = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0), AHEAD = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), T = V(), T2 = V(), P = V(), POLE = V();
const STANCE = 0.62, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = x => x * x * (3 - 2 * x);
/** a smooth closed line through [when, value…] */
function round(K, x, i = 1) {
  x -= Math.floor(x); const n = K.length; let a = n - 1; for (let j = 0; j < n; j++) if (x >= K[j][0]) a = j; const at = j => K[((j % n) + n) % n][0] + Math.floor(j / n), v = j => K[((j % n) + n) % n][i]; if (x < K[0][0]) x += 1;
  const w = at(a + 1) - at(a), t = (x - at(a)) / w, m = j => (v(j + 1) - v(j - 1)) / (at(j + 1) - at(j - 1)), u = 1 - t; return (1 + 2 * t) * u * u * v(a) + t * u * u * w * m(a) + t * t * (3 - 2 * t) * v(a + 1) - t * t * u * w * m(a + 1);
}
/** pitch of the sole over a double step in degrees, + toes up */
const TILT = [[0, 17], [0.07, 2], [0.14, 0], [0.36, -1], [0.48, -14], [0.62, -58], [0.7, -44], [0.8, -10], [0.9, 12]];
const FINGER = /^(Index|Middle|Ring|Pinky|Thumb)([123])([LR])$/;

export class Walker {
  /** kit: { mesh, rig, material }; `look` is what is this person's own: how far the arms swing, how upright, how long the steps */
  constructor(kit, look = {}) {
    const h = makeHuman(kit.mesh, kit.rig, kit.material); Object.assign(this, h); this.lods = kit.mesh.lods; this.look = { arms: 1, step: 1, stoop: 0, wide: 1, ...look }; this.phase = Math.random(); this.t = Math.random() * 60; this.go = 0; const b = this.bones; this.root.updateMatrixWorld(true); const at = n => V().setFromMatrixPosition(b[n].matrixWorld);
    this.saved = Object.values(b).map(o => [o, o.quaternion.clone(), o.position.clone()]); this.hip = at('Body').y; this.legs = {}; for (const s of 'LR') { const a = at('Foot' + s), t = at('PT' + s), u = at('UpperLeg' + s), k = at('LowerLeg' + s); this.legs[s] = { hip: u, ankle: a, long: u.distanceTo(k) + k.distanceTo(a), toe: Math.hypot(t.x - a.x, t.z - a.z), yaw: Math.atan2(t.x - a.x, t.z - a.z), q: b['Foot' + s].getWorldQuaternion(new THREE.Quaternion()) }; }
    this.mid = (this.legs.L.ankle.z + this.legs.R.ankle.z) / 2; this.fingers = Object.entries(b).map(([n, o]) => [n.match(FINGER), o]).filter(([m]) => m).map(([m, o]) => ({ o, thumb: m[1] === 'Thumb', i: +m[2], q: o.quaternion.clone() })); this.arm = {}; for (const s of 'LR') this.arm[s] = { d: at('LowerArm' + s).sub(at('UpperArm' + s)).normalize(), e: at('Wrist' + s).sub(at('LowerArm' + s)).normalize(), up: at('UpperArm' + s).distanceTo(at('LowerArm' + s)), low: at('LowerArm' + s).distanceTo(at('Wrist' + s)) };
  }
  detail(i) { if (this.mesh.geometry !== this.lods[i]) this.mesh.geometry = this.lods[i]; }
  rest() { for (const [o, q, p] of this.saved) { o.quaternion.copy(q); o.position.copy(p); } this.root.updateMatrixWorld(true); }
  curl(x) { for (const f of this.fingers) if (!f.thumb) f.o.quaternion.copy(f.q).multiply(Q.setFromAxisAngle(SIDE, -x * (f.i === 1 ? 0.6 : 0.9))); }
  /** turn a bone about an axis that belongs to the person (x across, y up, z ahead) */
  bend(n, axis, a, depth = 9) { if (Math.abs(a) > 1e-4) spin(this.bones[n], Q.setFromAxisAngle(T.copy(axis).applyQuaternion(this.root.quaternion), a), depth); }
  /** an arm: how far the upper arm is before the body, how bent the elbow, how far out, in radians */
  swingArm(s, fwd, elbow, out) {
    const q = s === 'L' ? 1 : -1, b = this.bones, A = this.arm[s], sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), d = V().set(q * Math.sin(out), -Math.cos(out) * Math.cos(fwd), Math.cos(out) * Math.sin(fwd)), f = V().set(q * Math.sin(out) * 0.25 - q * 0.12 * elbow, -Math.cos(fwd + elbow), Math.sin(fwd + elbow)).normalize();
    P.copy(sh).addScaledVector(d.applyQuaternion(this.root.quaternion), A.up).addScaledVector(f.applyQuaternion(this.root.quaternion), A.low); POLE.set(q * 0.35, -0.2, -1).applyQuaternion(this.root.quaternion); reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], P, POLE);
    // the hand hangs on in the line of the forearm, thumb ahead and a little inwards
    hand(b, s, f.clone().addScaledVector(T.set(-q * 0.12, -0.25, 0).applyQuaternion(this.root.quaternion), 1), new THREE.Vector3(-q * 0.35, 0, 1).applyQuaternion(this.root.quaternion));
  }
  /** the foot: ankle at p (own coordinates), the sole tilted, + toes up */
  putFoot(s, p, tilt, turn = 0) {
    const b = this.bones, L = this.legs[s], foot = b['Foot' + s]; T2.copy(p); this.root.localToWorld(T2); POLE.set(Math.sin(L.yaw) * 0.35, 0, 1).applyQuaternion(this.root.quaternion); reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, T2, POLE);
    Q2.setFromAxisAngle(T.set(Math.cos(L.yaw), 0, -Math.sin(L.yaw)), -tilt).multiply(L.q); if (turn) Q2.premultiply(Q.setFromAxisAngle(UP, turn)); Q2.premultiply(this.root.getWorldQuaternion(Q)); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q).invert().multiply(Q2)); foot.updateMatrixWorld(true);
  }
  /** walk or stand at x, y, z; yaw 0 looks to -z like everything in the game */
  walk(x, y, z, yaw, speed, dt) {
    const r = this.root, b = this.bones, K = this.look, long = this.legs.L.long; this.t += dt; this.go += ((speed > 0.15 ? 1 : 0) - this.go) * (1 - Math.exp(-6 * dt)); const go = this.go, v = Math.max(speed, 0.5), stride = Math.min(2.05 * long, (0.62 + 0.72 * v / 1.35) * 1.02 * long / 0.86 * K.step), half = stride * STANCE / 2; this.phase += speed * dt / stride; this.stride = stride;
    r.rotation.set(0, yaw + Math.PI, 0); r.position.set(x, y, z); this.rest(); const p = this.phase, wave = (at, n = 1) => Math.cos(2 * Math.PI * n * (p - at)), idle = Math.sin(this.t * 0.5) * (1 - go), breath = Math.sin(this.t * 1.6);
    // hips: highest over the straight leg, over to the side of the foot that carries, turned with the leg that goes ahead
    const b0 = b.Body; b0.position.y += (-0.019 * long + 0.016 * wave(0.31, 2) - 0.004) * go * 1; b0.position.x += (0.016 * Math.cos(2 * Math.PI * (p - 0.31)) * go + 0.014 * idle) * 1; b0.updateMatrixWorld(true);
    this.bend('Body', UP, -4.5 * DEG * wave(0) * go); this.bend('Body', AHEAD, (-2.6 * wave(0.31 + 0.5) * go + 1.4 * idle) * DEG); this.bend('Body', SIDE, 1.5 * DEG * go);
    this.bend('Abdomen', AHEAD, (2.6 * wave(0.31 + 0.5) * go - 1.4 * idle) * DEG * 0.9); this.bend('Torso', UP, 5 * DEG * wave(0) * go); this.bend('Chest', UP, 5.5 * DEG * wave(0.02) * go); this.bend('Torso', SIDE, (K.stoop + 0.35 * breath * (1 - go * 0.5)) * DEG); this.bend('Neck', UP, -6 * DEG * wave(0.02) * go + 0.16 * Math.sin(this.t * 0.23 + 1) * Math.max(0, Math.sin(this.t * 0.11))); this.bend('Neck', SIDE, -K.stoop * 0.7 * DEG);
    for (const [s, off] of [['L', 0], ['R', 0.5]]) {
      const L = this.legs[s], q = p + off, u = q - Math.floor(q), tilt = round(TILT, u) * DEG * go, h = L.ankle.y, heel = 0.055, toe = L.toe; let fz, fy;
      // where the sole's fixed point is: the heel while the toes are up, the ball while the heel is up
      const path = u < STANCE ? half - u * stride : (() => { const w = (u - STANCE) / (1 - STANCE), e = w - Math.sin(2 * Math.PI * w) / (2 * Math.PI) * 0.82; return -half + (2 * half) * e; })(); const up = u < STANCE ? 0 : Math.sin(Math.PI * Math.pow((u - STANCE) / (1 - STANCE), 0.8)) ** 1.3 * 0.022;
      if (tilt >= 0) { fz = -heel + heel * Math.cos(tilt) - h * Math.sin(tilt); fy = h * Math.cos(tilt) + heel * Math.sin(tilt); } else { const a = -tilt; fz = toe - toe * Math.cos(a) + h * Math.sin(a) ; fy = h * Math.cos(a) + toe * Math.sin(a); }
      const side = L.ankle.x * (1 - 0.42 * go) * K.wide - Math.sign(L.ankle.x) * 0.03 * (1 - go), st = this.mid + (L.ankle.z - this.mid) + 0.02 * (1 - go) * (s === 'L' ? 1 : -1); P.set(side, fy + up * go, st * (1 - go) + (this.mid + path + fz + 0.02) * go); this.putFoot(s, P.clone(), tilt);
      const a = this.wave2(q + 0.5), sw = K.arms; this.swingArm(s, (5 + 17 * sw * a) * DEG * go + (2 + 1.2 * idle) * DEG * (1 - go), ((3 + 6 * sw * (a + 1)) * go + 5 * (1 - go)) * DEG, (8.5 - 1.5 * go) * DEG * K.wide);
    }
    this.curl(0.42);
  }
  wave2(q) { return Math.cos(2 * Math.PI * (q - 0.03)); }
  /** seated: `at` is the group of the vehicle, seat its point (hips), feet and hands points in it; lean + forward, look: where the head turns */
  sit(at, { seat, feet, hands, lean = 0, look = 0, tilt = 0, curl = 0.8, knees = 0.12, elbows = 0.5, palms = null }, dt) {
    const r = this.root, b = this.bones; this.t += dt; if (r.parent !== at) at.add(r); r.position.set(seat[0], seat[1] - this.hip, seat[2]); r.rotation.set(0, Math.PI, 0); at.updateMatrixWorld(true); this.rest(); const W = this.wq ||= new THREE.Quaternion(), turn = (n, ax, a) => { if (Math.abs(a) > 1e-4) spin(b[n], Q.setFromAxisAngle(T.copy(ax).applyQuaternion(r.getWorldQuaternion(W)), a)); }, breath = Math.sin(this.t * 1.7) * 0.35 * DEG;
    turn('Body', SIDE, lean * 0.45); turn('Torso', SIDE, lean * 0.35 + breath); turn('Chest', SIDE, lean * 0.2); turn('Neck', SIDE, -lean * 0.55); turn('Head', SIDE, -lean * 0.3); turn('Neck', UP, look);
    for (const [s, q, i] of [['L', 1, 0], ['R', -1, 1]]) {
      const f = feet[i], L = this.legs[s], foot = b['Foot' + s]; P.set(...f); at.localToWorld(P); POLE.set(q * knees, 0.9, 0.7).applyQuaternion(r.getWorldQuaternion(W)); reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, P, POLE); const tl = Array.isArray(tilt) ? tilt[i] : tilt; Q2.setFromAxisAngle(SIDE, -tl).multiply(Q.setFromAxisAngle(UP, -L.yaw * 0.6)).multiply(L.q).premultiply(r.getWorldQuaternion(W)); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q).invert().multiply(Q2)); foot.updateMatrixWorld(true);
      const h = hands[i]; P.set(...h); at.localToWorld(P); POLE.set(q * elbows, -1, -0.35).applyQuaternion(r.getWorldQuaternion(W)); reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], P, POLE); if (palms) { const w = at.getWorldQuaternion(new THREE.Quaternion()), [dx, dy, dz, sx, sy, sz] = palms; hand(b, s, new THREE.Vector3(-q * dx, dy, dz).applyQuaternion(w), new THREE.Vector3(-q * sx, sy, sz).applyQuaternion(w)); }
    }
    this.curl(curl);
  }
}
