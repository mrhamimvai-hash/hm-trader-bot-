// How people move: clips made from recordings of real walking and running are mixed by speed, the hips turn to where the
// legs go while the chest stays on the target, and every foot keeps its place on the ground until it leaves it.
import * as THREE from 'three';

const V = () => new THREE.Vector3(), A = V(), B = V(), C = V(), D = V(), T1 = V(), T2 = V(), T3 = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const STANCE = 0.195; // half of what lies between the ankles of who stands, in metres: as wide as the shoulders
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export function swing(bone, from, to, depth) { // rotate a bone in world space so that direction `from` becomes `to`
  Q1.setFromUnitVectors(from, to); spin(bone, Q1, depth);
}
/** world matrices of a bone and what hangs on it, `depth` bones down: the fingers can wait until the picture is drawn */
export function refresh(bone, depth) { bone.updateMatrix(); bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix); if (depth > 0) for (const c of bone.children) refresh(c, depth - 1); }
/** turn a bone in world space */
export function spin(bone, q, depth = 9) { bone.getWorldQuaternion(Q2).premultiply(q); bone.parent.getWorldQuaternion(Q3).invert(); bone.quaternion.copy(Q3.multiply(Q2)); refresh(bone, depth); }
/** bend a two-bone limb so its end reaches a point, with the elbow or knee towards `pole` */
export function reach(upper, lower, end, target, pole) {
  A.setFromMatrixPosition(upper.matrixWorld); B.setFromMatrixPosition(lower.matrixWorld); end.isVector3 ? C.copy(end) : C.setFromMatrixPosition(end.matrixWorld);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, A.distanceTo(target))); T1.subVectors(target, A).normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos)); T2.copy(pole).addScaledVector(T1, -pole.dot(T1)).normalize();
  const knee = T3.copy(A).addScaledVector(T1, cos * l1).addScaledVector(T2, sin * l1), goal = T2.copy(T1).multiplyScalar(d).add(A);
  const e0 = B.clone().sub(A).normalize(), e1 = knee.clone().sub(A).normalize(), c0 = C.clone().sub(B).normalize().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(e0, e1)), g = goal.clone().sub(knee).normalize();
  swing(upper, e0, e1, 2); swing(lower, c0, g, 1);
}
const FWD = ['Walk', 'Jog', 'Run', 'Sprint'], BACK = ['WalkBack', 'JogBack'], AIR = ['Jump', 'Leap'], HIP = 0.95, TAKEOFF = 7, CYCLES = 1.890, DEG = Math.PI / 180; // CYCLES: double steps a second at full speed, quick and light
const TRUNK = ['Body', 'Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head', 'ShoulderL', 'ShoulderR'], WAIST = V();
/** x up to `from`, then ever slower towards `to` */
const cap = (x, from, to) => x <= from ? x : from + (to - from) * (1 - Math.exp(-(x - from) / (to - from)));
const smooth = x => x * x * (3 - 2 * x);

/**
 * One double step of a runner, laid out frame by frame after a film of one. 0 = the foot comes down. Until `OFF` it carries him and stands still on the ground,
 * then: when, how far the ankle is before the hips, how high, and how far the toes hang (degrees, 0 = flat, 90 = straight down)
 */
const TOUCH = 0.6, OFF = 0.28, SWING = [[0.37, -0.65, 0.36, 84], [0.47, -0.48, 0.52, 98], [0.57, -0.28, 0.55, 99], [0.67, -0.1, 0.5, 97], [0.77, 0.04, 0.39, 86], [0.85, 0.2, 0.28, 32], [0.93, 0.25, 0.17, 6]], ROLL = [[0, 0], [0.1, 0], [0.19, 16], [OFF, 52]];
/**
 * A jump, laid out in the same way after a film: from leaving the ground (0) to touching it (1). Legs: when, thigh and knee in degrees (0 = straight down, thigh + forward), how far the toes hang.
 * Both knees come up, then the right one stays up in front while the left leg stretches down, and both give before the ground. Arms: upper arm forward, elbow, out to the side, forearm turned in
 */
const HOP = { R: [[0, 16, 30, 8], [0.08, 0, 24, 44], [0.2, 46, 78, 44], [0.35, 56, 92, 34], [0.5, 66, 93, 26], [0.7, 76, 90, 20], [0.86, 76, 84, 16], [1, 56, 58, 2]], L: [[0, 16, 30, 8], [0.08, -5, 24, 48], [0.2, 20, 62, 58], [0.35, 34, 80, 56], [0.5, 20, 45, 50], [0.7, 6, 18, 46], [0.86, 6, 17, 36], [1, 28, 48, 8]] };
const FLY = { R: [[0, 0, 24, 18, 0], [0.1, 6, 30, 30, 0], [0.28, 44, 58, 62, 0], [0.5, 52, 78, 50, 8], [0.72, 50, 88, 40, 14], [0.88, 46, 84, 40, 12], [1, 14, 46, 34, 4]], L: [[0, 0, 24, 18, 0], [0.1, 6, 30, 30, 0], [0.28, 34, 46, 60, 0], [0.5, 40, 70, 50, 6], [0.72, 38, 78, 42, 10], [0.88, 34, 74, 42, 10], [1, 10, 42, 36, 4]] };
const wave = (p, top) => Math.cos(2 * Math.PI * (p - top));
/** a smooth line through points [x, y…]; `a` and `z` are the slopes at the ends */
function through(K, x, i, a, z) {
  let n = 0; while (n < K.length - 2 && x > K[n + 1][0]) n++; const last = K.length - 1, slope = m => m === 0 && a !== undefined ? a : m === last && z !== undefined ? z : (K[Math.min(m + 1, last)][i] - K[Math.max(m - 1, 0)][i]) / (K[Math.min(m + 1, last)][0] - K[Math.max(m - 1, 0)][0]);
  const w = K[n + 1][0] - K[n][0], t = clamp((x - K[n][0]) / w, 0, 1), u = 1 - t; return (1 + 2 * t) * u * u * K[n][i] + t * u * u * w * slope(n) + t * t * (3 - 2 * t) * K[n + 1][i] - t * t * u * w * slope(n + 1);
}

export class Gait {
  constructor(root, bones, clips, shape = null) {
    this.shape = shape; this.root = root; root.rotation.order = 'YXZ'; this.b = bones; this.mixer = new THREE.AnimationMixer(root); this.act = {}; this.info = {};
    for (const c of clips) { const a = (this.act[c.name] = this.mixer.clipAction(c)); this.info[c.name] = { stride: Math.abs(c.stride || 0), dur: c.duration, speed: Math.abs(c.stride || 0) / c.duration }; if (/Death|Punch|Hit/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    for (const n of ['Idle_Neutral', 'Idle_Gun']) this.act[n].timeScale = 0; // who stands, stands still
    root.updateMatrixWorld(true); this.face = {}; for (const n of ['Chest', 'Head']) this.face[n] = new THREE.Vector3(0, 0, 1).applyQuaternion(bones[n].getWorldQuaternion(new THREE.Quaternion()).invert());
    this.knee = {}; this.sole = {}; this.ball = {}; for (const s of 'LR') { this.ball[s] = V().setFromMatrixPosition(bones['PT' + s].matrixWorld).y; this.sole[s] = V().setFromMatrixPosition(bones['Foot' + s].matrixWorld).y; this.knee[s] = new THREE.Vector3(0, 0, 1).applyQuaternion(bones['UpperLeg' + s].getWorldQuaternion(new THREE.Quaternion()).invert()); }
    this.flat = {}; for (const s of 'LR') { const f = bones['Foot' + s], t = V().setFromMatrixPosition(bones['PT' + s].matrixWorld).sub(T1.setFromMatrixPosition(f.matrixWorld)); this.flat[s] = { yaw: Math.atan2(t.x, t.z), tip: Math.atan2(t.y, Math.hypot(t.x, t.z)), toe: t, q: f.getWorldQuaternion(new THREE.Quaternion()) }; } this.under = (V().setFromMatrixPosition(bones.FootL.matrixWorld).z + V().setFromMatrixPosition(bones.FootR.matrixWorld).z) / 2; this.rest = TRUNK.map(n => [bones[n], bones[n].quaternion.clone()]); this.stand = bones.Body.position.clone(); this.saved = Object.values(bones).map(o => [o, o.quaternion.clone(), o.position.clone()]); this.first = true; this.steps = 0; this.reset();
  }
  reset() {
    this.mixer.stopAllAction(); this.now = null; this.phase = 0; this.w = {}; this.move = 0; this.air = 0; this.fly = 0; this.airT = 0; this.crouch = 0; this.quick = 0; this.free = 0; this.prone = 0; this.dip = 0; this.dipT = 9; this.warp = 0; this.back = false; this.fight = 0; this.turning = false; this.turnT = 0; this.hip = null; this.vel = { x: 0, z: 0 }; this.acc = { x: 0, z: 0 }; this.feet = { L: { off: V(), lock: null, was: null }, R: { off: V(), lock: null, was: null } }; this.lift = { L: 0, R: 0 }; this.low = 0; this.dive = 0; this.sway = 0; this.chestGoal = 0; this.look = 0; this.bent = null; this.upright = 0; this.loose = 0;
    for (const n of [...FWD, ...BACK, ...AIR]) { const a = this.act[n]; a.reset(); a.timeScale = 0; a.weight = 0; a.play(); }
  }
  /** no walking for now: only the clip under all others */
  quiet() { this.move = this.air = 0; for (const n of [...FWD, ...BACK, ...AIR]) this.act[n].weight = 0; if (this.now) this.now.weight = 1; }
  /** the clip under all others: standing, a punch, dying */
  play(name, fade = 0.16) { const a = this.act[name]; if (!a || this.now === a) return a; a.reset().fadeIn(fade).play(); a.weight = 1; this.now?.fadeOut(fade); this.now = a; return a; }
  /** the clips of this moment, before anything is bent */
  mix(dt) { if (!this.first) for (const [o, q, v] of this.saved) { o.quaternion.copy(q); o.position.copy(v); } this.first = false; this.mixer.update(dt); for (const [o, q, v] of this.saved) { q.copy(o.quaternion); v.copy(o.position); } }
  /** the trunk of the recording bends far too much: it is put at rest here, and `live` gives it the little a real runner moves. Where the legs of the recording are is kept for `legs` */
  firm(punch, dt) {
    const b = this.b, raw = (this.raw ||= {}); for (const s of 'LR') { const f = b['Foot' + s], k = (raw[s] ||= { at: V(), toe: V(), turn: new THREE.Quaternion(), pole: V() }); k.at.setFromMatrixPosition(f.matrixWorld); k.toe.setFromMatrixPosition(b['PT' + s].matrixWorld).sub(k.at); f.getWorldQuaternion(k.turn); k.pole.copy(this.knee[s]).applyQuaternion(b['UpperLeg' + s].getWorldQuaternion(Q1)); }
    this.loose += ((punch ? 1 : 0) - this.loose) * ease(12, dt); const k = (1 - this.loose) * (1 - this.dive); if (k < 0.01) return;
    WAIST.copy(this.stand); WAIST.y += 0.004 - 0.034 * this.move + 0.03 * this.quick; b.Body.position.lerp(WAIST, k); for (const [o, q] of this.rest) o.quaternion.slerp(q, k); this.root.updateMatrixWorld(true); this.live(k * (1 - this.air), dt);
  }
  /** the light movement of waist, back and shoulders, as measured in films of runners: the shoulders turn against the legs and tip a little, the hip of the leading leg sinks, and the waist is highest while both feet are in the air */
  live(k, dt) {
    const b = this.b, F = V().set(-Math.sin(this.hip), 0, -Math.cos(this.hip)), step = (this.raw.L.at.clone().sub(this.raw.R.at).dot(F)) / (0.42 + 0.5 * this.quick), to = clamp(step, -1.15, 1.15) * this.move * (1 - this.crouch * 0.5); this.beat = (this.beat || 0) + (to - (this.beat || 0)) * ease(24, dt);
    const p = this.beatAt(), quick = this.quick, size = k * (0.4 + 0.6 * quick) * (this.back ? 0.5 : 1), g = (this.beat + (wave(p, 0.3) * this.move - this.beat) * quick) * size, arm = (this.beat + (wave(p, 0.325) * this.move - this.beat) * quick) * size, hop = this.beat + (wave(p, 0.44) - this.beat) * quick; if (Math.abs(this.beat) < 1e-4 && this.move < 0.01) return;
    b.Body.position.y += ((hop * hop - 0.5) * 0.05 - 0.025 * quick) * this.move * k * (0.35 + 0.65 * quick); b.Body.position.x -= 0.013 * arm; refresh(b.Body, 9);
    // the waist turns with the legs, the shoulders with the arms
    spin(b.Body, Q1.setFromAxisAngle(F, -3.2 * DEG * g).multiply(Q3.setFromAxisAngle(UP, -5 * DEG * g))); spin(b.Abdomen, Q1.setFromAxisAngle(F, 3.2 * DEG * g + 2.6 * DEG * arm).multiply(Q3.setFromAxisAngle(UP, 5 * DEG * g + 6 * DEG * arm))); spin(b.Chest, Q1.setFromAxisAngle(F, -4 * DEG * arm).multiply(Q3.setFromAxisAngle(UP, 10 * DEG * arm)));
    spin(b.Neck, Q1.setFromAxisAngle(F, 1 * DEG * arm).multiply(Q3.setFromAxisAngle(UP, -13 * DEG * arm)));
  }
  yawOf(n) { D.copy(this.face[n]).applyQuaternion(this.b[n].getWorldQuaternion(Q1)); return Math.atan2(-D.x, -D.z); }
  chestYaw() { return this.yawOf('Chest'); }

  /** `p` tells how the person moves, `pos` where to draw it. fight: the chest follows p.yaw; near: worth the finer work; ground(x, z, y): height below a foot */
  update(p, pos, { fight = false, still = 'Idle_Neutral', near = false, ground = null, hold = false, arms = false }, dt) {
    this.fine = near;
    const b = this.b, r = this.root, speed = Math.hypot(p.vx, p.vz), moving = speed > 0.35; if (dt <= 0) dt = 1e-4;
    // ---- which way do the hips go
    if (this.hip === null) this.hip = p.yaw; const way = moving ? Math.atan2(-p.vx, -p.vz) : p.yaw, turn = wrap(way - p.yaw); let goal = this.hip, warp = 0, rate = 11;
    if (moving && fight) { this.back = Math.abs(turn) > (this.back ? 1.7 : 2.0); const h = this.back ? wrap(turn - Math.PI) : turn, c = clamp(h, -HIP, HIP); goal = p.yaw + c; warp = h - c; } else if (moving) { this.back = false; goal = way; }
    else { const d = wrap(p.yaw - this.hip); if (Math.abs(d) > (fight ? 0.75 : 0.4)) this.turning = true; if (this.turning && Math.abs(d) < 0.04) this.turning = false; if (this.turning) { goal = p.yaw; rate = fight ? 30 : 7; } }
    if (moving) this.turning = false; const d = wrap(goal - this.hip); this.hip = wrap(this.hip + clamp(d * ease(rate, dt), -(fight ? 24 : 13) * dt, (fight ? 24 : 13) * dt)); this.warp += (warp - this.warp) * ease(12, dt); this.fight += ((fight ? 1 : 0) - this.fight) * ease(14, dt);
    // ---- leaning into a start, a stop and a bend
    const k = ease(10, dt), ax = (p.vx - this.vel.x) / dt, az = (p.vz - this.vel.z) / dt; this.vel.x = p.vx; this.vel.z = p.vz; this.acc.x += (clamp(ax, -30, 30) - this.acc.x) * k; this.acc.z += (clamp(az, -30, 30) - this.acc.z) * k; const soft = (this.tilt ||= { x: 0, z: 0 }), k2 = ease(16, dt); soft.x += (this.acc.x - soft.x) * k2; soft.z += (this.acc.z - soft.z) * k2;
    const s = Math.sin(this.hip), c = Math.cos(this.hip), fwd = -s * soft.x - c * soft.z, right = c * soft.x - s * soft.z, on = p.grounded ? 1 : 0, dive = p.vault ? Math.sin(Math.PI * Math.min(1, p.vault.t * 1.05)) : 0; this.dive = (this.dive || 0) + (dive - (this.dive || 0)) * ease(24, dt); r.position.set(pos.x, pos.y - this.dive * 0.2, pos.z); r.rotation.set(clamp(fwd * 0.004, -0.04, 0.04) * on + this.dive * 0.62, this.hip + Math.PI, 0);
    // ---- in the air
    this.airT = p.grounded ? 0 : this.airT + dt; if (!p.grounded) this.fall = p.vy; else if (this.wasAir && this.fall < -3) { this.dip = clamp(-this.fall * 0.036, 0.08, 0.34) * (1 - 0.45 * this.quick); this.dipT = 0; this.phase = TOUCH; } this.wasAir = this.airT > 0.05; this.air += ((this.wasAir ? 1 : 0) - this.air) * ease(this.wasAir ? 20 : 13, dt); if (this.wasAir) this.fly += (clamp((TAKEOFF - p.vy) / (2 * TAKEOFF), 0, 1) - this.fly) * ease(30, dt); else if (this.air < 0.05) this.fly = 0;
    // ---- which clips, how much of each, and how fast
    const list = this.back ? BACK : FWD, I = this.info, first = I[list[0]].speed, T = {}; let share = clamp(speed / first, 0, 1); if (!moving) share = 0; if (this.back) share = Math.max(share, moving ? 1 : 0); this.move += (share - this.move) * ease(share ? 20 : 13, dt);
    let i = 0; while (i < list.length - 2 && speed > I[list[i + 1]].speed) i++; const mix = clamp((speed - I[list[i]].speed) / (I[list[i + 1]].speed - I[list[i]].speed), 0, 1); T[list[i]] = 1 - mix; T[list[i + 1]] = mix;
    let sum = 0, stride = 0; for (const n of [...FWD, ...BACK]) { const w = (this.w[n] = (this.w[n] || 0) + ((T[n] || 0) - (this.w[n] || 0)) * ease(14, dt)); sum += w; stride += w * I[n].stride; } stride /= sum || 1; let pace = 0; for (const n of [...FWD, ...BACK]) pace += (this.w[n] / (sum || 1)) * I[n].speed; this.quick += ((moving && !this.back && !p.crouch ? clamp((speed - 3.4) / 2, 0, 1) : 0) - this.quick) * ease(12, dt); const calm = clamp(Math.sqrt(speed / pace), 0.92, 1.22), wide = moving ? calm + (speed / (CYCLES * (stride || 1)) - calm) * this.quick : 1; this.wide = (this.wide || 1) + (wide - (this.wide || 1)) * ease(8, dt); this.long = stride * this.wide; // faster than the recording: longer steps, not only quicker ones
    const was = this.phase; if (this.move > 0.02 && !this.wasAir) this.phase += ((Math.max(speed, moving ? first * 0.7 : 0.4) / (stride * this.wide)) * dt); if (p.grounded && moving && Math.floor(this.phase * 2) !== Math.floor(was * 2)) this.steps++; this.phase %= 1; const land = 1 - this.air;
    for (const n of [...FWD, ...BACK]) { const a = this.act[n]; a.weight = (this.w[n] / (sum || 1)) * this.move * land; if (a.weight < 0.004) a.weight = 0; a.time = this.phase * I[n].dur; } const leap = clamp((speed - 1.5) / 2, 0, 1); this.leap = this.air < 0.05 ? leap : this.leap ?? leap; for (const [n, w] of [['Leap', this.leap], ['Jump', 1 - this.leap]]) { const a = this.act[n]; a.weight = this.air * w; if (a.weight < 0.004) a.weight = 0; a.time = this.fly * I[n].dur * 0.999; }
    if (!hold) this.play(still); if (this.now) this.now.weight = Math.max(1e-3, (1 - this.move) * land); this.mix(dt); r.updateMatrixWorld(true); this.firm(still === 'Punch_Right', dt);
    // ---- chest and head
    this.chestGoal = wrap(p.yaw - (still === 'Idle_Neutral' ? 0 : 0.3)); if (this.fight > 0.01) { const t = clamp(wrap(this.chestGoal - this.chestYaw()), -1.5, 1.5) * this.fight; for (const [n, q] of [['Abdomen', 0.3], ['Torso', 0.35], ['Chest', 0.35]]) spin(b[n], Q1.setFromAxisAngle(UP, t * q), n === 'Chest' ? 4 : 1); const tip = (p.pitch || 0) * 0.45 * this.fight; if (Math.abs(tip) > 0.01) spin(b.Chest, Q1.setFromAxisAngle(T1.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), tip), 3); }
    const chest = this.chestYaw(), see = clamp(wrap(p.yaw - chest), -1.1, 1.1), nod = wrap(chest + see * (fight ? 1 : 0.6) - this.yawOf('Head')) * 0.8; this.look += (nod - this.look) * ease(12, dt); spin(b.Neck, Q1.setFromAxisAngle(UP, this.look * 0.4), 1); spin(b.Head, Q1.setFromAxisAngle(UP, this.look * 0.6));
    this.wet = clamp((this.wet || 0) + (p.swim ? dt * 4 : -dt * 4), 0, 1); if (this.wet > 0) this.swim(p, pos, speed, dt); else if (p.lie > 0 || this.prone > 0) this.lie(p, pos, arms, speed, dt, ground); else this.legs(p, pos, near, ground, moving, dt); this.free += ((arms && !(p.lie > 0) && !this.wet ? 1 : 0) - this.free) * ease(16, dt); if (this.free > 0.02) this.arms(pos, dt);
  }

  legs(p, pos, near, ground, moving, dt) {
    const b = this.b; this.crouch += ((p.crouch ? 1 : 0) - this.crouch) * ease(11, dt); this.dipT += dt; const dip = this.dipT < 0.42 ? this.dip * Math.sin(Math.PI * Math.sqrt(this.dipT / 0.42)) : 0, land = 1 - this.air; let low = (0.5 - 0.21 * this.move) * this.crouch * land + dip; const kneel = this.crouch * (1 - this.move) * land, stand = (1 - this.move) * land * (1 - this.crouch), F = T3.set(-Math.sin(this.hip), 0, -Math.cos(this.hip)).clone(), R = V().set(-F.z, 0, F.x);
    this.turnT = this.turning ? this.turnT + dt : 0; const feet = [];
    for (const s of 'LR') {
      const foot = b['Foot' + s], raw = this.raw[s], at = raw.at.clone(), turn = raw.turn.clone(), pole = raw.pole.clone(), f = this.feet[s];
      if (Math.abs(this.warp) > 0.01) { Q1.setFromAxisAngle(UP, this.warp); const lx = at.x - pos.x, lz = at.z - pos.z, cs = Math.cos(this.warp), sn = Math.sin(this.warp); at.x = pos.x + lx * cs + lz * sn; at.z = pos.z - lx * sn + lz * cs; turn.premultiply(Q1.setFromAxisAngle(UP, this.warp * 0.6)); }
      if (near && Math.abs(this.wide - 1) > 0.01) { const gx = -Math.sin(this.hip + this.warp), gz = -Math.cos(this.hip + this.warp), l = ((at.x - pos.x) * gx + (at.z - pos.z) * gz) * (this.wide - 1) * this.move * land; at.x += gx * l; at.z += gz * l; }
      const q = s === 'L' ? -1 : 1; if (stand > 0.002) { // who stands: both feet level, under the shoulders, the toes ahead; with the gun up the left one a little in front
        const n = this.flat[s], out = (9 + (q > 0 ? 9 : 0) * this.fight) * DEG, a = this.hip + Math.PI - q * out; T1.copy(pos).addScaledVector(R, STANCE * q).addScaledVector(F, this.under - (0.012 + 0.07 * this.fight) * q); T1.y = pos.y + this.sole[s]; at.lerp(T1, stand); turn.slerp(Q2.setFromAxisAngle(UP, a - n.yaw).multiply(n.q), stand); raw.toe.lerp(T2.copy(n.toe).applyAxisAngle(UP, a - n.yaw), stand); pole.lerp(T2.set(Math.sin(a), 0.1, Math.cos(a)), stand);
      }
      const h = at.y - pos.y - this.sole[s]; let up = 0;
      if (near) {
        // a foot that carries weight stays on its spot; what it owes to the clip fades while it is in the air
        const toe = raw.toe.clone(); if (this.warp) toe.applyAxisAngle(UP, this.warp * 0.6); const ball = toe.add(at), tip = ball.y - pos.y - this.ball[s], vx = f.was ? (ball.x - f.was.x) / dt : 9, vz = f.was ? (ball.z - f.was.z) / dt : 9, slow = Math.hypot(vx, vz); f.was = ball; const held = land > 0.6 && Math.min(h, tip) < 0.035 && slow < (f.lock ? 2.6 : 1.7) && !(this.turning && Math.sin(this.turnT * 15 + (s === 'L' ? 0 : Math.PI)) > 0);
        if (held) { f.lock ||= ball.clone().add(f.off); f.off.set(f.lock.x - ball.x, 0, f.lock.z - ball.z); const far = f.off.length(); if (far > 0.2) { f.off.multiplyScalar(0.2 / far); f.lock = null; } if (stand > 0.6 && !this.turning) { f.off.multiplyScalar(1 - ease(7, dt)); f.lock?.copy(ball).add(f.off); up = Math.min(0.05, f.off.length() * 0.4); } } else { f.lock = null; f.off.multiplyScalar(1 - ease(12, dt)); } at.add(f.off);
        this.lift[s] += ((this.turning ? Math.max(0, Math.sin(this.turnT * 15 + (s === 'L' ? 0 : Math.PI))) * 0.09 : 0) - this.lift[s]) * ease(25, dt); up += this.lift[s];
        if (ground && land > 0.5) { const g = clamp(ground(at.x, at.z, pos.y + 0.1) - pos.y, -0.4, 0.4); f.g = (f.g ?? g) + (g - (f.g ?? g)) * ease(18, dt); } else f.g = 0;
      } else { f.was = f.lock = null; f.g = 0; f.off.set(0, 0, 0); }
      const ahead = (at.x - pos.x) * F.x + (at.z - pos.z) * F.z;
      if (kneel > 0.01) { const l = s === 'L' ? 0.27 : -0.3, side = q * (s === 'L' ? 0.15 : 0.13), x = pos.x + F.x * l + R.x * side, z = pos.z + F.z * l + R.z * side; at.x += (x - at.x) * kneel; at.z += (z - at.z) * kneel; if (s === 'R') { at.y += 0.075 * kneel; turn.premultiply(Q1.setFromAxisAngle(R, -52 * DEG * kneel)); pole.lerp(V().copy(F).addScaledVector(UP, -0.9), kneel); } else pole.lerp(V().copy(F).addScaledVector(R, -0.25).addScaledVector(UP, 0.6), kneel); }
      const run = this.quick * land * (1 - this.crouch) * (1 - this.dive); if (run > 0.01) this.stride(s, pos, at, turn, pole, run);
      const fly = this.air * (1 - this.dive); if (fly > 0.01) this.hop(s, at, turn, pole, F, R, fly);
      if (this.dive > 0.01) { at.addScaledVector(F, (0.12 * q - ahead) * 0.7 * this.dive); at.y += (pos.y + 0.36 + 0.1 * q - at.y) * this.dive; }
      at.y += up + f.g; feet.push({ s, foot, at, turn, pole, g: f.g });
    }
    // the recorded runners bend far forward; here the back stays nearly upright, a little more forward the faster it goes
    const spine = V().setFromMatrixPosition(b.UpperArmL.matrixWorld).add(T1.setFromMatrixPosition(b.UpperArmR.matrixWorld)).sub(T1.setFromMatrixPosition(b.UpperLegL.matrixWorld)).sub(T1.setFromMatrixPosition(b.UpperLegR.matrixWorld)), bent = Math.atan2(spine.dot(F), spine.y) - this.root.rotation.x, pace = Math.hypot(p.vx, p.vz), want = (this.back ? 0 : 2 + clamp(pace - 1, 0, 5.6) * 3.25) * DEG; this.bent = this.bent === null || this.move < 0.05 ? bent : this.bent + (bent - this.bent) * ease(9, dt); this.upright += ((want - this.bent) * this.move * (1 - this.crouch) * land - this.upright) * ease(20, dt); const up = this.upright;
    const down = Math.min(0, feet[0].g, feet[1].g); this.low += (down - this.low) * ease(15, dt); low -= this.low;
    A.setFromMatrixPosition(b.Body.matrixWorld); A.y -= low; b.Body.position.copy(b.Body.parent.worldToLocal(A)); refresh(b.Body, 8); if (Math.abs(up) > 0.005) { spin(b.Body, Q1.setFromAxisAngle(R, -up * 0.4), 9); spin(b.Abdomen, Q1.setFromAxisAngle(R, -up * 0.45), 6); spin(b.Chest, Q1.setFromAxisAngle(R, -up * 0.35), 5); spin(b.Neck, Q1.setFromAxisAngle(R, up * 0.35), 2); spin(b.Head, Q1.setFromAxisAngle(R, up * 0.6), 1); } const f = T3.set(-Math.sin(this.hip + this.warp), 0.1, -Math.cos(this.hip + this.warp)).clone();
    if (this.dive > 0.01) { spin(b.Abdomen, Q1.setFromAxisAngle(R, -0.5 * this.dive), 6); spin(b.Neck, Q1.setFromAxisAngle(R, 0.55 * this.dive), 2); }
    const give = (0.07 + 0.1 * smooth(clamp((this.fly - 0.85) / 0.15, 0, 1))) * this.air * (1 - this.dive) + dip * 1.1; if (give > 0.005) { spin(b.Abdomen, Q1.setFromAxisAngle(R, -give), 6); spin(b.Neck, Q1.setFromAxisAngle(R, give * 0.6), 2); } // leaning a little into it
    if (this.crouch > 0.01) spin(b.Abdomen, Q1.setFromAxisAngle(T1.set(Math.cos(this.hip), 0, -Math.sin(this.hip)), -(0.22 + 0.2 * kneel) * this.crouch * land), 6);
    for (const l of feet) { l.pole.lerp(f, (0.35 + 0.4 * this.crouch) * (1 - kneel)).normalize(); reach(b['UpperLeg' + l.s], b['LowerLeg' + l.s], l.foot, l.at, l.pole); l.foot.quaternion.copy(b['LowerLeg' + l.s].getWorldQuaternion(Q2).invert().multiply(l.turn)); refresh(l.foot, 1); }
  }
  /** where a runner's foot is in this moment of the cycle; high boots come down from a little higher, or they would brush the ground. The ball of a foot on the ground stays where it is, he runs over it */
  stride(s, pos, at, turn, pole, k) {
    const a = this.hip + this.warp, F = T2.set(-Math.sin(a), 0, -Math.cos(a)), R = D.set(-F.z, 0, F.x), n = this.flat[s], q = s === 'L' ? -1 : 1, p = (this.beatAt() + (s === 'L' ? 0.5 : 0)) % 1, long = this.long, reach = Math.hypot(n.toe.x, n.toe.z), front = -0.13 + long * OFF / 2;
    const stand = (t, deg) => { const c = Math.cos(deg * DEG), i = Math.sin(deg * DEG); return [front - long * t - reach * c - n.toe.y * i, this.ball[s] + reach * i - n.toe.y * c]; };
    let x, y, deg; if (p < OFF) { deg = through(ROLL, p, 1, 0); [x, y] = stand(p, deg); } else { const K = [[OFF, ...stand(OFF, ROLL[3][1]), ROLL[3][1]], ...SWING.map(([t, u, h, d]) => [t, u, h + Math.max(0, this.sole[s] - 0.087) * clamp((t - 0.77) / 0.16, 0, 1), d]), [1, ...stand(0, 0), 0]]; x = through(K, p, 1, -long * 0.8, -long * 0.6); y = through(K, p, 2, undefined, -0.5); deg = through(K, p, 3, undefined, -40); }
    C.copy(pos).addScaledVector(F, x).addScaledVector(R, q * (0.045 - (s === 'L' ? 0.03 : 0.055) * Math.max(0, wave(p, 0.58)))); C.y += y; at.lerp(C, k); // behind him the foot comes in to the middle
    Q1.setFromAxisAngle(R, -deg * DEG).multiply(Q3.setFromAxisAngle(UP, Math.atan2(F.x, F.z) - n.yaw + q * (clamp(deg / 90, 0, 1) * 0.28 - 0.04))).multiply(n.q); turn.slerp(Q1, k); pole.lerp(C.copy(F).addScaledVector(R, q * 0.2).addScaledVector(UP, 0.15), k);
  }
  /** the leg of somebody in the air */
  hop(s, at, turn, pole, F, R, k) {
    const b = this.b, K = HOP[s], u = this.fly, a = through(K, u, 1) * DEG, e = a - through(K, u, 2) * DEG, n = this.flat[s], q = s === 'L' ? -1 : 1, hip = A.setFromMatrixPosition(b['UpperLeg' + s].matrixWorld), l1 = hip.distanceTo(B.setFromMatrixPosition(b['LowerLeg' + s].matrixWorld)), l2 = B.distanceTo(C.setFromMatrixPosition(b['Foot' + s].matrixWorld));
    C.copy(hip).addScaledVector(F, l1 * Math.sin(a) + l2 * Math.sin(e)).addScaledVector(UP, -l1 * Math.cos(a) - l2 * Math.cos(e)).addScaledVector(R, q * 0.02); at.lerp(C, k);
    Q1.setFromAxisAngle(R, -through(K, u, 3) * DEG).multiply(Q3.setFromAxisAngle(UP, Math.atan2(F.x, F.z) - n.yaw - q * 0.08)).multiply(n.q); turn.slerp(Q1, k); pole.lerp(C.copy(F).addScaledVector(UP, 0.3).addScaledVector(R, q * 0.06), k);
  }
  /** where in the cycle he is, by the right foot */
  beatAt() { return (this.phase - TOUCH + 1) % 1; }
  /** bend an arm to a point; hand, forearm and elbow go around the body, never through it */
  limb(s, end, pole, side = true) {
    const b = this.b, U = b['UpperArm' + s], L = b['LowerArm' + s], W = b['Wrist' + s]; if (!this.shape || !this.fine) return reach(U, L, W, end, pole); if (side) for (let i = 0; i < 2; i++) end.add(this.shape.push(end, 0.055, V())); reach(U, L, W, end, pole);
    const out = V().setFromMatrixPosition(U.matrixWorld).sub(T1.setFromMatrixPosition(b['UpperArm' + (s === 'L' ? 'R' : 'L')].matrixWorld)).normalize().addScaledVector(UP, -0.4);
    for (let i = 0; i < 6; i++) { // the elbow turns around the line from the shoulder to the hand, away from the body
      const sh = V().setFromMatrixPosition(U.matrixWorld), el = V().setFromMatrixPosition(L.matrixWorld), w = V().setFromMatrixPosition(W.matrixWorld), e = V(); for (const [x, y, k, r] of [[sh, el, 1, 0.06], [el, w, 0.3, 0.06], [el, w, 0.6, 0.055]]) { const c = this.shape.push(T1.copy(x).lerp(y, k), r, V()); if (c.length() > e.length()) e.copy(c); }
      const deep = e.length(); if (deep < 0.004) break; pole = el.addScaledVector(e, 1.2).addScaledVector(out, deep * 1.5).sub(sh.add(w).multiplyScalar(0.5)).normalize(); reach(U, L, W, end, pole);
    }
  }
  /** empty hands: at a walk the arms hang and swing, at a run the elbows are bent and the fists go from the hip to the chest, each against the leg of its side; out for balance in a jump, beside the knees when kneeling */
  arms(pos, dt = 1) {
    const b = this.b, yaw = this.chestYaw(), F = V().set(-Math.sin(yaw), 0, -Math.cos(yaw)), R = V().set(-F.z, 0, F.x), land = 1 - this.air, run = this.quick * land * this.move, walk = Math.max(0, this.move - this.quick) * land * (1 - this.crouch), creep = this.crouch * this.move * land, kneel = this.crouch * (1 - this.move) * land, still = (1 - this.move) * land * (1 - this.crouch), hf = V().set(-Math.sin(this.hip), 0, -Math.cos(this.hip)), step = V().setFromMatrixPosition(b.FootL.matrixWorld).sub(T1.setFromMatrixPosition(b.FootR.matrixWorld)).dot(hf); this.sway += (clamp(step / (0.55 + 0.35 * this.quick), -1, 1) - this.sway) * ease(26, dt); const beat = this.sway + (wave(this.beatAt(), 0.325) - this.sway) * run; // at a run the arms keep the time of the film
    const w = this.free; if (w < 0.02) return; this.shape?.pose(); const sum = run + walk + creep + kneel + still + this.air || 1;
    for (const [s, q] of [['L', -1], ['R', 1]]) {
      const lift = Math.max(0, -beat * q) * run * Math.min(1, w); if (lift > 0.01) spin(b['Shoulder' + s], Q1.setFromAxisAngle(F, -q * 2.5 * DEG * lift)); // the shoulder goes up with the elbow behind
      const U = b['UpperArm' + s], L = b['LowerArm' + s], W = b['Wrist' + s], sh = V().setFromMatrixPosition(U.matrixWorld), el = V().setFromMatrixPosition(L.matrixWorld), l1 = sh.distanceTo(el), l2 = el.distanceTo(V().setFromMatrixPosition(W.matrixWorld)), k = beat * q, fore = Math.max(0, k);
      // angle of the upper arm (0 hangs, + forward), bend of the elbow, how far out, and how far the forearm turns in
      const mix = (r, a, c, n, t, j) => (run * r + walk * a + creep * c + kneel * n + still * t + this.air * through(FLY[s], this.fly, j)) / sum, A = mix(k * 44 - 10 - Math.max(0, -k) * 16, k * 25 - 1, k * 16 + 12, 14, -3, 1) * DEG, E = mix(74 + k * 24, 20 + fore * 16, 58, 36, 16, 2) * DEG, O = mix(20 - fore * 2 + Math.max(0, -k) * 21, 11, 24, 34, 12, 3), I = mix(8 + fore * 24, 4, 12, 0, 0, 4);
      const dir = (a, o) => V().copy(F).multiplyScalar(Math.sin(a) * Math.cos(o)).addScaledVector(UP, -Math.cos(a) * Math.cos(o)).addScaledVector(R, q * Math.sin(o)), u = dir(A, O * DEG), l = dir(A + E, (O * 0.4 - I) * DEG);
      const end = V().copy(sh).addScaledVector(u, l1).addScaledVector(l, l2), pole = V().copy(sh).addScaledVector(u, l1).sub(T1.copy(sh).add(end).multiplyScalar(0.5)); end.lerp(T1.setFromMatrixPosition(W.matrixWorld), 1 - Math.min(1, w)); if (end.y < pos.y + 0.1) end.y = pos.y + 0.1; this.limb(s, end, pole.normalize());
      // the thumb looks forward while the arm hangs and up when the elbow is bent
      const t = V().setFromMatrixPosition(W.matrixWorld).sub(T1.setFromMatrixPosition(L.matrixWorld)).normalize(), side = V().copy(F).multiplyScalar(-t.y).addScaledVector(UP, t.dot(F)).addScaledVector(R, -q * 0.3); hand(b, s, t, side, Math.min(1, w));
    }
  }

  /** in deep water (its surface is at 0): on the belly, one arm after the other over the water and pulling below it, the legs beating; who waits stands in the water and keeps himself up */
  swim(p, pos, speed, dt) {
    const b = this.b, r = this.root, w = smooth(this.wet), go = (this.stroke = (this.stroke || 0) + (clamp((speed - 0.5) / 1.2, 0, 1) - (this.stroke || 0)) * ease(5, dt)), k = go * w; this.move = Math.min(this.move, 1 - w); this.crouch = 0; this.prone = 0; if (p.swim) this.hip = wrap(this.hip + wrap((p.lay ?? p.yaw) - this.hip) * ease(9, dt)); this.swimT = (this.swimT || 0) + dt * (3.6 + 1.6 * go);
    const F = V().set(-Math.sin(this.hip), 0, -Math.cos(this.hip)), R = V().set(-F.z, 0, F.x), t = this.swimT, roll = Math.sin(t) * 0.34 * k, bob = Math.sin(t * 2) * 0.025;
    r.position.set(pos.x, pos.y, pos.z); r.rotation.set((12 + 60 * go) * DEG * w, this.hip + Math.PI, 0); r.updateMatrixWorld(true); const hip = V().setFromMatrixPosition(b.Body.matrixWorld), aim = V().copy(pos).addScaledVector(F, -0.12 - 0.2 * go); aim.y = -0.56 + 0.47 * go + bob; b.Body.position.copy(b.Body.parent.worldToLocal(hip.lerp(aim, w))); refresh(b.Body, 9);
    if (k > 0.02) { spin(b.Body, Q1.setFromAxisAngle(F, roll * 0.5), 9); spin(b.Torso, Q1.setFromAxisAngle(F, roll * 0.7), 6); spin(b.Chest, Q1.setFromAxisAngle(R, 10 * DEG * k), 5); spin(b.Neck, Q1.setFromAxisAngle(R, 24 * DEG * k), 2); spin(b.Neck, Q1.setFromAxisAngle(F, -roll * 0.7), 2); spin(b.Head, Q1.setFromAxisAngle(R, 28 * DEG * k), 1); }
    for (const [s, q] of [['L', -1], ['R', 1]]) {
      const foot = b['Foot' + s], h = V().setFromMatrixPosition(b['UpperLeg' + s].matrixWorld), kick = Math.sin(t * 2.4 + (q > 0 ? 0 : Math.PI)), cyc = t * 1.1 + (q > 0 ? 0 : Math.PI), low = V().copy(h).addScaledVector(F, 0.1 + 0.2 * Math.cos(cyc)).addScaledVector(R, q * 0.09).addScaledVector(UP, -0.69 + 0.1 * Math.sin(cyc)), back = V().copy(h).addScaledVector(F, -0.83).addScaledVector(R, q * 0.04).addScaledVector(UP, -0.09 + kick * 0.13), to = low.lerp(back, go).lerp(V().setFromMatrixPosition(foot.matrixWorld), 1 - w);
      reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, to, V().copy(F).multiplyScalar(1 - 0.8 * go).addScaledVector(R, q * 0.25).addScaledVector(UP, -go).normalize());
      const n = this.flat[s], turn = new THREE.Quaternion().setFromAxisAngle(UP, this.hip + Math.PI - n.yaw).multiply(n.q).premultiply(Q1.setFromAxisAngle(R, -(38 + 118 * go - kick * 14 * go) * DEG)); foot.quaternion.slerp(b['LowerLeg' + s].getWorldQuaternion(Q2).invert().multiply(turn), w); refresh(foot, 1);
      const a = t + (q > 0 ? 0 : Math.PI), c = Math.cos(a), n1 = Math.sin(a), sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), over = Math.max(0, -n1), swing = V().copy(sh).addScaledVector(F, 0.1 + 0.42 * c).addScaledVector(R, q * (0.02 + 0.2 * over)).addScaledVector(UP, n1 > 0 ? -0.46 * n1 : 0.24 * over + 0.02), scull = V().copy(sh).addScaledVector(F, 0.3).addScaledVector(R, q * (0.2 + 0.13 * Math.sin(t * 1.3))).addScaledVector(UP, -0.27), end = scull.lerp(swing, go).lerp(V().setFromMatrixPosition(b['Wrist' + s].matrixWorld), 1 - w);
      reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], end, V().copy(R).multiplyScalar(q).addScaledVector(UP, -0.5 * (1 - go) + go * (over ? 0.9 * over : -0.1)).addScaledVector(F, -0.25).normalize());
      const d = V().setFromMatrixPosition(b['Wrist' + s].matrixWorld).sub(T1.setFromMatrixPosition(b['LowerArm' + s].matrixWorld)).normalize().addScaledVector(F, 0.25 * go); hand(b, s, d.normalize(), V().copy(R).multiplyScalar(-q).addScaledVector(UP, 0.1), w); // flat hands, the palms push the water
    }
  }
  /** down on the belly: the hands go to the ground first, the legs stretch out behind, and the same way back */
  lie(p, pos, arms, speed, dt, ground) {
    const b = this.b, r = this.root, raw = clamp(p.lie ?? 0, 0, 1), k = smooth(raw); this.prone = raw; this.crouch = 1; this.move = Math.min(this.move, 1 - k); const yaw = p.lay ?? p.yaw; this.hip = wrap(this.hip + wrap(yaw - this.hip) * Math.min(1, raw * 2)); if (raw === 0) return this.legs(p, pos, false, null, false, dt);
    const F = V().set(-Math.sin(this.hip), 0, -Math.cos(this.hip)), R = V().set(-F.z, 0, F.x); this.crawlT = (this.crawlT || 0) + speed * dt * 5.2; const go = Math.min(1, speed) * k, wave = Math.sin(this.crawlT);
    r.position.set(pos.x, pos.y, pos.z); r.rotation.set(k * 78 * DEG, this.hip + Math.PI, wave * 0.05 * go); r.updateMatrixWorld(true);
    // hips: from the crouch to the ground, a little hop in between
    const hip = V().copy(pos).addScaledVector(F, -0.3 * k).addScaledVector(R, wave * 0.03 * go); hip.y = pos.y + 0.48 + (0.155 - 0.48) * k + Math.sin(Math.PI * raw) * 0.09; b.Body.position.copy(b.Body.parent.worldToLocal(hip)); refresh(b.Body, 9);
    if (k > 0.05) { spin(b.Abdomen, Q1.setFromAxisAngle(R, 9 * DEG * k), 6); spin(b.Chest, Q1.setFromAxisAngle(R, 12 * DEG * k), 4); const see = clamp(wrap(p.yaw - this.hip), -1.1, 1.1); spin(b.Neck, Q1.setFromAxisAngle(R, 26 * DEG * k), 2); spin(b.Head, Q1.setFromAxisAngle(R, 30 * DEG * k), 1); if (Math.abs(see) > 0.02) { spin(b.Neck, Q1.setFromAxisAngle(UP, see * 0.4 * k), 2); spin(b.Head, Q1.setFromAxisAngle(UP, see * 0.5 * k), 1); } }
    for (const [s, q] of [['L', -1], ['R', 1]]) {
      const foot = b['Foot' + s], pull = Math.max(0, wave * q) * go, z0 = s === 'L' ? 0.2 : -0.25, h0 = A.setFromMatrixPosition(b['UpperLeg' + s].matrixWorld), kn = B.setFromMatrixPosition(b['LowerLeg' + s].matrixWorld), leg = h0.distanceTo(kn) + kn.distanceTo(C.setFromMatrixPosition(foot.matrixWorld)), back = (h0.x - pos.x) * F.x + (h0.z - pos.z) * F.z - leg * 0.997, at = V().copy(pos).addScaledVector(F, z0 + (back + pull * 0.3 - z0) * k).addScaledVector(R, q * (0.13 + (0.04 + pull * 0.2) * k)); at.y = pos.y + 0.09 + 0.025 * k + Math.sin(Math.PI * raw) * 0.1;
      const pole = V().copy(F).multiplyScalar(1 - k * 0.8).addScaledVector(R, q * (0.1 + 0.1 * k + pull * 1.4)).addScaledVector(UP, -1.1 * k); reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, at, pole.normalize());
      const n = this.flat[s], turn = new THREE.Quaternion().setFromAxisAngle(UP, this.hip + Math.PI - n.yaw - q * 0.1).multiply(n.q).premultiply(Q1.setFromAxisAngle(R, -(168 * DEG + n.tip - pull * 0.9) * k)).premultiply(Q1.setFromAxisAngle(UP, q * 0.24 * k)); foot.quaternion.copy(b['LowerLeg' + s].getWorldQuaternion(Q2).invert().multiply(turn)); refresh(foot, 1); // on the instep: toes back and down, the sole to the sky
      if (!arms) continue; const sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), pull2 = -wave * q * go * 0.16, hold = V().copy(sh).addScaledVector(F, 0.36 + pull2).addScaledVector(R, -q * 0.1); hold.y = pos.y + 0.06 + Math.max(0, -wave * q) * go * 0.05; const dive = V().copy(sh).addScaledVector(F, 0.3).addScaledVector(UP, -0.45); if (dive.y < pos.y + 0.06) dive.y = pos.y + 0.06; const to = dive.lerp(hold, k); reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], to, V().copy(R).multiplyScalar(q * 0.8).addScaledVector(UP, -0.7).addScaledVector(F, -0.2).normalize()); hand(b, s, V().copy(F).addScaledVector(R, -q * 0.5).addScaledVector(UP, -0.1).normalize(), V().copy(R).multiplyScalar(-q), k);
    }
    // the whole body lies along the slope under it
    let up = 0, side = 0, high = 0; if (ground) { const g = (f, l) => ground(pos.x + F.x * f + R.x * l, pos.z + F.z * f + R.z * l, pos.y + 0.3); const a = g(0.5, 0), z = g(-0.9, 0); up = clamp(Math.atan2(a - z, 1.4), -0.6, 0.6); high = clamp((a * 0.9 + z * 0.5) / 1.4 - pos.y, -0.15, 0.15); side = clamp(Math.atan2(g(-0.2, 0.3) - g(-0.2, -0.3), 0.6), -0.5, 0.5); }
    const tilt = (this.tip ||= { up, side, high }), e = ease(10, dt); if (raw < 0.1) { tilt.up = up; tilt.side = side; tilt.high = high; } tilt.high += (high - tilt.high) * e; tilt.up += (up - tilt.up) * e; tilt.side += (side - tilt.side) * e; if (Math.abs(tilt.up) + Math.abs(tilt.side) + Math.abs(tilt.high) > 0.004) { r.position.y += tilt.high * k; r.quaternion.premultiply(Q1.setFromAxisAngle(R, tilt.up * k)).premultiply(Q1.setFromAxisAngle(F, -tilt.side * k)); r.updateMatrixWorld(true); }
  }
}
/** turn a hand so that its fingers point along `dir` and the side of the index finger towards `side` */
export function hand(b, s, dir, side, k = 1) {
  const w = b['Wrist' + s]; refresh(w, 1); const P0 = V().setFromMatrixPosition(w.matrixWorld), d = V().setFromMatrixPosition(b['Middle1' + s].matrixWorld).sub(P0).normalize(), a = V().setFromMatrixPosition(b['Index1' + s].matrixWorld).sub(T2.setFromMatrixPosition(b['Pinky1' + s].matrixWorld)), frame = (y, x) => { const z = x.clone().cross(y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(HM.makeBasis(y.clone().cross(z), y, z)); };
  const q = frame(dir.normalize(), side).multiply(frame(d, a).invert()); if (k < 1) q.slerp(HQ.identity(), 1 - k); spin(w, q, 0);
}
const HM = new THREE.Matrix4(), HQ = new THREE.Quaternion();
