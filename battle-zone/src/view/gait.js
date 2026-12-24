// How people move: clips made from recordings of real walking and running are mixed by speed, the hips turn to where the
// legs go while the chest stays on the target, and every foot keeps its place on the ground until it leaves it.
import * as THREE from 'three';

const E1 = new THREE.Euler(), QT = new THREE.Quaternion(), turnBy = (o, x, y, z) => o.quaternion.multiply(QT.setFromEuler(E1.set(x, y, z)));
const V = () => new THREE.Vector3(), A = V(), B = V(), C = V(), D = V(), T1 = V(), T2 = V(), T3 = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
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
const FWD = ['Walk', 'Jog', 'Run', 'Sprint'], BACK = ['WalkBack', 'JogBack'], AIR = ['Jump', 'Leap'], HIP = 0.95, TAKEOFF = 7, CYCLES = 1.92, DEG = Math.PI / 180; // CYCLES: double steps a second at full speed, quick and light
const smooth = x => x * x * (3 - 2 * x);

export class Gait {
  constructor(root, bones, clips, shape = null) {
    this.shape = shape; this.root = root; root.rotation.order = 'YXZ'; this.b = bones; this.mixer = new THREE.AnimationMixer(root); this.act = {}; this.info = {};
    for (const c of clips) { const a = (this.act[c.name] = this.mixer.clipAction(c)); this.info[c.name] = { stride: Math.abs(c.stride || 0), dur: c.duration, speed: Math.abs(c.stride || 0) / c.duration }; if (/Death|Punch|Hit/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    root.updateMatrixWorld(true); this.face = {}; for (const n of ['Chest', 'Head']) this.face[n] = new THREE.Vector3(0, 0, 1).applyQuaternion(bones[n].getWorldQuaternion(new THREE.Quaternion()).invert());
    this.knee = {}; this.sole = {}; this.ball = {}; for (const s of 'LR') { this.ball[s] = V().setFromMatrixPosition(bones['PT' + s].matrixWorld).y; this.sole[s] = V().setFromMatrixPosition(bones['Foot' + s].matrixWorld).y; this.knee[s] = new THREE.Vector3(0, 0, 1).applyQuaternion(bones['UpperLeg' + s].getWorldQuaternion(new THREE.Quaternion()).invert()); }
    this.saved = Object.values(bones).map(o => [o, o.quaternion.clone(), o.position.clone()]); this.first = true; this.steps = 0; this.reset();
  }
  reset() {
    this.mixer.stopAllAction(); this.now = null; this.phase = 0; this.w = {}; this.move = 0; this.air = 0; this.fly = 0; this.airT = 0; this.crouch = 0; this.quick = 0; this.free = 0; this.prone = 0; this.dip = 0; this.dipT = 9; this.warp = 0; this.back = false; this.fight = 0; this.turning = false; this.turnT = 0; this.hip = null; this.vel = { x: 0, z: 0 }; this.acc = { x: 0, z: 0 }; this.feet = { L: { off: V(), lock: null, was: null }, R: { off: V(), lock: null, was: null } }; this.lift = { L: 0, R: 0 }; this.low = 0; this.dive = 0; this.sway = 0; this.chestGoal = 0; this.look = 0; this.bent = null; this.upright = 0;
    for (const n of [...FWD, ...BACK, ...AIR]) { const a = this.act[n]; a.reset(); a.timeScale = 0; a.weight = 0; a.play(); }
  }
  /** no walking for now: only the clip under all others */
  quiet() { for (const n of ['Chest', 'Neck', 'ShoulderL', 'ShoulderR']) this.b[n].scale.setScalar(1); this.move = this.air = 0; for (const n of [...FWD, ...BACK, ...AIR]) this.act[n].weight = 0; if (this.now) this.now.weight = 1; }
  /** the clip under all others: standing, a punch, dying */
  play(name, fade = 0.16) { const a = this.act[name]; if (!a || this.now === a) return a; a.reset().fadeIn(fade).play(); a.weight = 1; this.now?.fadeOut(fade); this.now = a; return a; }
  /** the clips of this moment, before anything is bent */
  mix(dt) { if (!this.first) for (const [o, q, v] of this.saved) { o.quaternion.copy(q); o.position.copy(v); } this.first = false; this.mixer.update(dt); for (const [o, q, v] of this.saved) { q.copy(o.quaternion); v.copy(o.position); } }
  /** nobody alive stands still: the chest fills, faster after a run, and the weight goes from leg to leg */
  live(p, speed, fight, dt) {
    const b = this.b, L = (this.life ||= { t: 0, w: Math.random() * 60, tired: 0, q: 0 }), calm = (1 - this.move) * (1 - this.air); L.tired += (clamp((speed - 3) / 3, 0, 1) - L.tired) * (1 - Math.exp(-dt / (speed > 3 ? 5 : 9))); L.t += dt * (0.27 + 0.42 * L.tired); L.w += dt;
    const x = L.t % 1, air = x < 0.4 ? 0.5 - 0.5 * Math.cos((Math.PI * x) / 0.4) : 0.5 + 0.5 * Math.cos((Math.PI * (x - 0.4)) / 0.6), deep = 0.018 + 0.026 * L.tired, k = 1 + air * deep; // in is quicker than out
    b.Chest.scale.setScalar(k); for (const n of ['Neck', 'ShoulderL', 'ShoulderR']) b[n].scale.setScalar(1 / k);
    L.r = (L.r || 0) + ((fight ? 0 : this.quick * (1 - this.air)) - (L.r || 0)) * ease(8, dt); if (L.r > 0.01) { turnBy(b.Abdomen, 0.10 * L.r, 0, 0); turnBy(b.Torso, 0.06 * L.r, 0, 0); turnBy(b.Neck, -0.10 * L.r, 0, 0); } L.q += (calm * (p.crouch || p.lie > 0 ? 0 : 1) - L.q) * ease(4, dt); if (L.q < 0.01) return; const side = Math.sin(L.w * 0.75) * 0.7 + Math.sin(L.w * 0.31 + 2) * 0.3, aim = p.ads ? 0.35 : 1;
    b.Body.position.addScaledVector(T1.set(1, 0, 0), side * 0.02 * L.q * aim); b.Body.position.y -= Math.abs(side) * 0.006 * L.q * aim; turnBy(b.Hips, 0, 0, side * 0.022 * L.q * aim); turnBy(b.Torso, (0.5 - air) * (0.012 + 0.03 * L.tired) * L.q * aim, 0, -side * 0.02 * L.q * aim);
    if (!fight) turnBy(b.Head, Math.sin(L.w * 0.53) * 0.03 * L.q, (Math.sin(L.w * 0.41) + Math.sin(L.w * 0.97 + 1)) * 0.07 * L.q, 0);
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
    else { const d = wrap(p.yaw - this.hip); if (Math.abs(d) > (fight ? 0.75 : 0.4)) this.turning = true; if (this.turning && Math.abs(d) < 0.04) this.turning = false; if (this.turning) { goal = p.yaw; rate = 7; } }
    if (moving) this.turning = false; const d = wrap(goal - this.hip); this.hip = wrap(this.hip + clamp(d * ease(rate, dt), -13 * dt, 13 * dt)); this.warp += (warp - this.warp) * ease(12, dt); this.fight += ((fight ? 1 : 0) - this.fight) * ease(14, dt);
    // ---- leaning into a start, a stop and a bend
    const k = ease(10, dt), ax = (p.vx - this.vel.x) / dt, az = (p.vz - this.vel.z) / dt; this.vel.x = p.vx; this.vel.z = p.vz; this.acc.x += (clamp(ax, -30, 30) - this.acc.x) * k; this.acc.z += (clamp(az, -30, 30) - this.acc.z) * k; const soft = (this.tilt ||= { x: 0, z: 0 }), k2 = ease(16, dt); soft.x += (this.acc.x - soft.x) * k2; soft.z += (this.acc.z - soft.z) * k2;
    const s = Math.sin(this.hip), c = Math.cos(this.hip), fwd = -s * soft.x - c * soft.z, right = c * soft.x - s * soft.z, on = p.grounded ? 1 : 0, dive = p.vault ? Math.sin(Math.PI * Math.min(1, p.vault.t * 1.05)) : 0; this.dive = (this.dive || 0) + (dive - (this.dive || 0)) * ease(24, dt); r.position.set(pos.x, pos.y - this.dive * 0.2, pos.z); r.rotation.set(clamp(fwd * 0.014, -0.16, 0.16) * on + this.dive * 0.62, this.hip + Math.PI, clamp(right * 0.014, -0.16, 0.16) * on);
    // ---- in the air
    this.airT = p.grounded ? 0 : this.airT + dt; if (!p.grounded) this.fall = p.vy; else if (this.wasAir && this.fall < -3) { this.dip = clamp(-this.fall * 0.028, 0.08, 0.3); this.dipT = 0; } this.wasAir = this.airT > 0.05; this.air += ((this.wasAir ? 1 : 0) - this.air) * ease(this.wasAir ? 20 : 13, dt); if (this.wasAir) this.fly += (clamp((TAKEOFF - p.vy) / (2 * TAKEOFF), 0, 1) - this.fly) * ease(30, dt); else if (this.air < 0.05) this.fly = 0;
    // ---- which clips, how much of each, and how fast
    const list = this.back ? BACK : FWD, I = this.info, first = I[list[0]].speed, T = {}; let share = clamp(speed / first, 0, 1); if (!moving) share = 0; if (this.back) share = Math.max(share, moving ? 1 : 0); this.move += (share - this.move) * ease(share ? 20 : 13, dt);
    let i = 0; while (i < list.length - 2 && speed > I[list[i + 1]].speed) i++; const mix = clamp((speed - I[list[i]].speed) / (I[list[i + 1]].speed - I[list[i]].speed), 0, 1); T[list[i]] = 1 - mix; T[list[i + 1]] = mix;
    let sum = 0, stride = 0; for (const n of [...FWD, ...BACK]) { const w = (this.w[n] = (this.w[n] || 0) + ((T[n] || 0) - (this.w[n] || 0)) * ease(14, dt)); sum += w; stride += w * I[n].stride; } stride /= sum || 1; let pace = 0; for (const n of [...FWD, ...BACK]) pace += (this.w[n] / (sum || 1)) * I[n].speed; this.quick += ((moving && !this.back && !p.crouch ? clamp((speed - 3.4) / 2, 0, 1) : 0) - this.quick) * ease(12, dt); const calm = clamp(Math.sqrt(speed / pace), 0.92, 1.22), wide = moving ? calm + (speed / (CYCLES * (stride || 1)) - calm) * this.quick : 1; this.wide = (this.wide || 1) + (wide - (this.wide || 1)) * ease(8, dt); // faster than the recording: longer steps, not only quicker ones
    const was = this.phase; if (this.move > 0.02) this.phase += ((Math.max(speed, moving ? first * 0.7 : 0.4) / (stride * this.wide)) * dt); if (p.grounded && moving && Math.floor(this.phase * 2) !== Math.floor(was * 2)) this.steps++; this.phase %= 1; const land = 1 - this.air;
    for (const n of [...FWD, ...BACK]) { const a = this.act[n]; a.weight = (this.w[n] / (sum || 1)) * this.move * land; if (a.weight < 0.004) a.weight = 0; a.time = this.phase * I[n].dur; } const leap = clamp((speed - 1.5) / 2, 0, 1); this.leap = this.air < 0.05 ? leap : this.leap ?? leap; for (const [n, w] of [['Leap', this.leap], ['Jump', 1 - this.leap]]) { const a = this.act[n]; a.weight = this.air * w; if (a.weight < 0.004) a.weight = 0; a.time = this.fly * I[n].dur * 0.999; }
    if (!hold) this.play(still); if (this.now) this.now.weight = Math.max(1e-3, (1 - this.move) * land); this.mix(dt); this.live(p, speed, fight, dt); r.updateMatrixWorld(true);
    // ---- chest and head
    this.chestGoal = wrap(p.yaw - (still === 'Idle_Neutral' ? 0 : 0.3)); if (this.fight > 0.01) { const t = wrap(this.chestGoal - this.chestYaw()) * this.fight; for (const [n, q] of [['Abdomen', 0.3], ['Torso', 0.35], ['Chest', 0.35]]) spin(b[n], Q1.setFromAxisAngle(UP, t * q), n === 'Chest' ? 4 : 1); const tip = (p.pitch || 0) * 0.45 * this.fight; if (Math.abs(tip) > 0.01) spin(b.Chest, Q1.setFromAxisAngle(T1.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), tip), 3); }
    const chest = this.chestYaw(), see = clamp(wrap(p.yaw - chest), -1.1, 1.1), nod = wrap(chest + see * (fight ? 1 : 0.6) - this.yawOf('Head')) * 0.8; this.look += (nod - this.look) * ease(12, dt); spin(b.Neck, Q1.setFromAxisAngle(UP, this.look * 0.4), 1); spin(b.Head, Q1.setFromAxisAngle(UP, this.look * 0.6));
    if (p.lie > 0 || this.prone > 0) this.lie(p, pos, arms, speed, dt); else this.legs(p, pos, near, ground, moving, dt); this.free += ((arms && !(p.lie > 0) ? 1 : 0) - this.free) * ease(16, dt); if (this.free > 0.02) this.arms(pos, dt);
  }

  legs(p, pos, near, ground, moving, dt) {
    const b = this.b; this.crouch += ((p.crouch ? 1 : 0) - this.crouch) * ease(11, dt); this.dipT += dt; const dip = this.dipT < 0.42 ? this.dip * Math.sin(Math.PI * Math.sqrt(this.dipT / 0.42)) : 0, land = 1 - this.air; let low = (0.5 - 0.21 * this.move) * this.crouch * land + dip; const kneel = this.crouch * (1 - this.move) * land, tuck = this.air * Math.sin(Math.PI * clamp(this.fly * 0.92 + 0.04, 0, 1)), stand = (1 - this.move) * land * (1 - this.crouch), F = T3.set(-Math.sin(this.hip), 0, -Math.cos(this.hip)).clone(), R = V().set(-F.z, 0, F.x);
    this.turnT = this.turning ? this.turnT + dt : 0; const feet = [];
    for (const s of 'LR') {
      const foot = b['Foot' + s], at = V().setFromMatrixPosition(foot.matrixWorld), turn = foot.getWorldQuaternion(new THREE.Quaternion()), pole = this.knee[s].clone().applyQuaternion(b['UpperLeg' + s].getWorldQuaternion(Q1)), f = this.feet[s];
      if (Math.abs(this.warp) > 0.01) { Q1.setFromAxisAngle(UP, this.warp); const lx = at.x - pos.x, lz = at.z - pos.z, cs = Math.cos(this.warp), sn = Math.sin(this.warp); at.x = pos.x + lx * cs + lz * sn; at.z = pos.z - lx * sn + lz * cs; turn.premultiply(Q1.setFromAxisAngle(UP, this.warp * 0.6)); }
      if (near && Math.abs(this.wide - 1) > 0.01) { const gx = -Math.sin(this.hip + this.warp), gz = -Math.cos(this.hip + this.warp), l = ((at.x - pos.x) * gx + (at.z - pos.z) * gz) * (this.wide - 1) * this.move * land; at.x += gx * l; at.z += gz * l; }
      const h = at.y - pos.y - this.sole[s]; let up = 0;
      if (near) {
        // a foot that carries weight stays on its spot; what it owes to the clip fades while it is in the air
        const toe = V().setFromMatrixPosition(b['PT' + s].matrixWorld).sub(T1.setFromMatrixPosition(foot.matrixWorld)); if (this.warp) toe.applyAxisAngle(UP, this.warp * 0.6); const ball = toe.add(at), tip = ball.y - pos.y - this.ball[s], vx = f.was ? (ball.x - f.was.x) / dt : 9, vz = f.was ? (ball.z - f.was.z) / dt : 9, slow = Math.hypot(vx, vz); f.was = ball; const held = land > 0.6 && Math.min(h, tip) < 0.035 && slow < (f.lock ? 2.6 : 1.7) && !(this.turning && Math.sin(this.turnT * 15 + (s === 'L' ? 0 : Math.PI)) > 0);
        if (held) { f.lock ||= ball.clone().add(f.off); f.off.set(f.lock.x - ball.x, 0, f.lock.z - ball.z); const far = f.off.length(); if (far > 0.2) { f.off.multiplyScalar(0.2 / far); f.lock = null; } } else { f.lock = null; f.off.multiplyScalar(1 - ease(12, dt)); } at.add(f.off);
        this.lift[s] += ((this.turning ? Math.max(0, Math.sin(this.turnT * 15 + (s === 'L' ? 0 : Math.PI))) * 0.09 : 0) - this.lift[s]) * ease(25, dt); up = this.lift[s];
        if (ground && land > 0.5) { const g = clamp(ground(at.x, at.z, pos.y + 0.1) - pos.y, -0.4, 0.4); f.g = (f.g ?? g) + (g - (f.g ?? g)) * ease(18, dt); } else f.g = 0;
      } else { f.was = f.lock = null; f.g = 0; f.off.set(0, 0, 0); }
      const q = s === 'L' ? -1 : 1, ahead = (at.x - pos.x) * F.x + (at.z - pos.z) * F.z;
      if (stand > 0.02) { const o = 0.055 * stand * q; at.addScaledVector(R, o); turn.premultiply(Q1.setFromAxisAngle(UP, -q * (s === 'L' ? 6 : 16) * DEG * stand)); }
      if (kneel > 0.01) { const l = s === 'L' ? 0.27 : -0.3, side = q * (s === 'L' ? 0.15 : 0.13), x = pos.x + F.x * l + R.x * side, z = pos.z + F.z * l + R.z * side; at.x += (x - at.x) * kneel; at.z += (z - at.z) * kneel; if (s === 'R') { at.y += 0.075 * kneel; turn.premultiply(Q1.setFromAxisAngle(R, -52 * DEG * kneel)); pole.lerp(V().copy(F).addScaledVector(UP, -0.9), kneel); } else pole.lerp(V().copy(F).addScaledVector(R, -0.25).addScaledVector(UP, 0.6), kneel); }
      if (this.quick > 0.02 && land > 0.05 && h > 0.05) { const e = this.quick * land * clamp((h - 0.05) / 0.15, 0, 1); at.y += h * 0.32 * e * (ahead < 0.1 ? 1 : 0.4); at.addScaledVector(R, -((at.x - pos.x) * R.x + (at.z - pos.z) * R.z) * 0.3 * e); } // the heel comes up high behind
      if (tuck > 0.01) { at.addScaledVector(F, -ahead * 0.42 * tuck); at.y += (ahead > 0 ? 0.3 : 0.2) * tuck; }
      if (this.dive > 0.01) { at.addScaledVector(F, (0.12 * q - ahead) * 0.7 * this.dive); at.y += (pos.y + 0.36 + 0.1 * q - at.y) * this.dive; }
      at.y += up + f.g; feet.push({ s, foot, at, turn, pole, g: f.g });
    }
    // the recorded runners bend far forward; here the back stays nearly upright, a little more forward the faster it goes
    const spine = V().setFromMatrixPosition(b.Neck.matrixWorld).sub(T1.setFromMatrixPosition(b.Body.matrixWorld)), bent = Math.atan2(spine.dot(F), spine.y) - this.root.rotation.x, pace = Math.hypot(p.vx, p.vz), want = (this.back ? 0 : 2 + clamp(pace - 1, 0, 5.6) * 1.9) * DEG; this.bent = this.bent === null || this.move < 0.05 ? bent : this.bent + (bent - this.bent) * ease(9, dt); this.upright += ((want - this.bent) * this.move * (1 - this.crouch) * land - this.upright) * ease(20, dt); const up = this.upright;
    const down = Math.min(0, feet[0].g, feet[1].g); this.low += (down - this.low) * ease(15, dt); low -= this.low; const still = low < 0.004 && Math.abs(this.warp) < 0.01 && Math.abs(up) < 0.02 && !near; if (still) return;
    A.setFromMatrixPosition(b.Body.matrixWorld); A.y -= low; b.Body.position.copy(b.Body.parent.worldToLocal(A)); refresh(b.Body, 8); if (Math.abs(up) > 0.005) { spin(b.Body, Q1.setFromAxisAngle(R, -up * 0.55), 9); spin(b.Abdomen, Q1.setFromAxisAngle(R, -up * 0.45), 6); spin(b.Neck, Q1.setFromAxisAngle(R, up * 0.4), 2); spin(b.Head, Q1.setFromAxisAngle(R, up * 0.45), 1); } const f = T3.set(-Math.sin(this.hip + this.warp), 0.1, -Math.cos(this.hip + this.warp)).clone();
    // at a run arms and legs do the work: the trunk neither rolls, nods nor twists with the steps
    const firm = this.quick * this.move * land * (1 - this.crouch); if (firm > 0.02) {
      const line = V().setFromMatrixPosition(b.Neck.matrixWorld).sub(T1.setFromMatrixPosition(b.Body.matrixWorld)), roll = (Math.atan2(line.dot(R), line.y) + this.root.rotation.z) * firm, nod = (Math.atan2(line.dot(F), line.y) - this.root.rotation.x - want) * 0.8 * firm, sh = V().setFromMatrixPosition(b.UpperArmR.matrixWorld).sub(T1.setFromMatrixPosition(b.UpperArmL.matrixWorld)), twist = clamp(wrap(Math.atan2(-sh.z, sh.x) - this.hip), -0.6, 0.6) * 0.72 * firm * (1 - this.fight);
      spin(b.Abdomen, Q1.setFromAxisAngle(F, -roll * 0.6), 6); spin(b.Abdomen, Q1.setFromAxisAngle(R, nod * 0.6), 6); spin(b.Torso, Q1.setFromAxisAngle(F, -roll * 0.6), 5); spin(b.Torso, Q1.setFromAxisAngle(R, nod * 0.6), 5); spin(b.Chest, Q1.setFromAxisAngle(UP, -twist), 4); spin(b.Neck, Q1.setFromAxisAngle(UP, twist), 2);
    }
    if (this.dive > 0.01) { spin(b.Abdomen, Q1.setFromAxisAngle(R, -0.5 * this.dive), 6); spin(b.Neck, Q1.setFromAxisAngle(R, 0.55 * this.dive), 2); }
    if (this.crouch > 0.01) spin(b.Abdomen, Q1.setFromAxisAngle(T1.set(Math.cos(this.hip), 0, -Math.sin(this.hip)), -(0.22 + 0.2 * kneel) * this.crouch * land), 6);
    for (const l of feet) { l.pole.lerp(f, (0.35 + 0.4 * this.crouch) * (1 - kneel)).normalize(); reach(b['UpperLeg' + l.s], b['LowerLeg' + l.s], l.foot, l.at, l.pole); l.foot.quaternion.copy(b['LowerLeg' + l.s].getWorldQuaternion(Q2).invert().multiply(l.turn)); refresh(l.foot, 1); }
  }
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
    const b = this.b, yaw = this.chestYaw(), F = V().set(-Math.sin(yaw), 0, -Math.cos(yaw)), R = V().set(-F.z, 0, F.x), land = 1 - this.air, run = this.quick * land * this.move, walk = Math.max(0, this.move - this.quick) * land * (1 - this.crouch), creep = this.crouch * this.move * land, kneel = this.crouch * (1 - this.move) * land, still = (1 - this.move) * land * (1 - this.crouch), hf = V().set(-Math.sin(this.hip), 0, -Math.cos(this.hip)), step = V().setFromMatrixPosition(b.FootL.matrixWorld).sub(T1.setFromMatrixPosition(b.FootR.matrixWorld)).dot(hf); this.sway += (clamp(step / (0.55 + 0.35 * this.quick), -1, 1) - this.sway) * ease(26, dt);
    const w = this.free; if (w < 0.02) return; this.shape?.pose(); const sum = run + walk + creep + kneel + still + this.air || 1;
    for (const [s, q] of [['L', -1], ['R', 1]]) {
      const U = b['UpperArm' + s], L = b['LowerArm' + s], W = b['Wrist' + s], sh = V().setFromMatrixPosition(U.matrixWorld), el = V().setFromMatrixPosition(L.matrixWorld), l1 = sh.distanceTo(el), l2 = el.distanceTo(V().setFromMatrixPosition(W.matrixWorld)), k = this.sway * q, fore = Math.max(0, k);
      // angle of the upper arm (0 hangs, + forward), bend of the elbow, how far out, and how far the forearm turns in
      const mix = (r, a, c, n, t, j) => (run * r + walk * a + creep * c + kneel * n + still * t + this.air * j) / sum, A = mix(k * 44 - 10, k * 25 - 1, k * 16 + 12, 14, -3, 8 + q * 26) * DEG, E = mix(66 + k * 30, 20 + fore * 16, 58, 36, 16, 68) * DEG, O = mix(15 - fore * 5, 11, 24, 34, 12, 42), I = mix(8 + fore * 24, 4, 12, 0, 0, -8);
      const dir = (a, o) => V().copy(F).multiplyScalar(Math.sin(a) * Math.cos(o)).addScaledVector(UP, -Math.cos(a) * Math.cos(o)).addScaledVector(R, q * Math.sin(o)), u = dir(A, O * DEG), l = dir(A + E, (O * 0.4 - I) * DEG);
      const end = V().copy(sh).addScaledVector(u, l1).addScaledVector(l, l2), pole = V().copy(sh).addScaledVector(u, l1).sub(T1.copy(sh).add(end).multiplyScalar(0.5)); end.lerp(T1.setFromMatrixPosition(W.matrixWorld), 1 - Math.min(1, w)); if (end.y < pos.y + 0.1) end.y = pos.y + 0.1; this.limb(s, end, pole.normalize());
      // the thumb looks forward while the arm hangs and up when the elbow is bent
      const t = V().setFromMatrixPosition(W.matrixWorld).sub(T1.setFromMatrixPosition(L.matrixWorld)).normalize(), side = V().copy(F).multiplyScalar(-t.y).addScaledVector(UP, t.dot(F)).addScaledVector(R, -q * 0.3); hand(b, s, t, side, Math.min(1, w));
    }
  }

  /** down on the belly: the hands go to the ground first, the legs stretch out behind, and the same way back */
  lie(p, pos, arms, speed, dt) {
    const b = this.b, r = this.root, raw = clamp(p.lie ?? 0, 0, 1), k = smooth(raw); this.prone = raw; this.crouch = 1; this.move = Math.min(this.move, 1 - k); const yaw = p.lay ?? p.yaw; this.hip = wrap(this.hip + wrap(yaw - this.hip) * Math.min(1, raw * 2)); if (raw === 0) return this.legs(p, pos, false, null, false, dt);
    const F = V().set(-Math.sin(this.hip), 0, -Math.cos(this.hip)), R = V().set(-F.z, 0, F.x); this.crawlT = (this.crawlT || 0) + speed * dt * 5.2; const go = Math.min(1, speed) * k, wave = Math.sin(this.crawlT);
    r.position.set(pos.x, pos.y, pos.z); r.rotation.set(k * 78 * DEG, this.hip + Math.PI, wave * 0.05 * go); r.updateMatrixWorld(true);
    // hips: from the crouch to the ground, a little hop in between
    const hip = V().copy(pos).addScaledVector(F, -0.3 * k).addScaledVector(R, wave * 0.03 * go); hip.y = pos.y + 0.48 + (0.155 - 0.48) * k + Math.sin(Math.PI * raw) * 0.09; b.Body.position.copy(b.Body.parent.worldToLocal(hip)); refresh(b.Body, 9);
    if (k > 0.05) { spin(b.Abdomen, Q1.setFromAxisAngle(R, 9 * DEG * k), 6); spin(b.Chest, Q1.setFromAxisAngle(R, 12 * DEG * k), 4); const see = clamp(wrap(p.yaw - this.hip), -1.1, 1.1); spin(b.Neck, Q1.setFromAxisAngle(R, 26 * DEG * k), 2); spin(b.Head, Q1.setFromAxisAngle(R, 30 * DEG * k), 1); if (Math.abs(see) > 0.02) { spin(b.Neck, Q1.setFromAxisAngle(UP, see * 0.4 * k), 2); spin(b.Head, Q1.setFromAxisAngle(UP, see * 0.5 * k), 1); } }
    for (const [s, q] of [['L', -1], ['R', 1]]) {
      const foot = b['Foot' + s], pull = Math.max(0, wave * q) * go, z0 = s === 'L' ? 0.2 : -0.25, at = V().copy(pos).addScaledVector(F, z0 + (-1.13 + pull * 0.3 - z0) * k).addScaledVector(R, q * (0.13 + (0.11 + pull * 0.16) * k)); at.y = pos.y + 0.09 + Math.sin(Math.PI * raw) * 0.1;
      const pole = V().copy(F).multiplyScalar(1 - k * 0.8).addScaledVector(R, q * (0.1 + 0.5 * k + pull)).addScaledVector(UP, -0.7 * k); reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, at, pole.normalize());
      const toe = V().setFromMatrixPosition(b['PT' + s].matrixWorld).sub(T1.setFromMatrixPosition(foot.matrixWorld)).normalize(), want = V().copy(F).multiplyScalar(1 - k * 1.55).addScaledVector(R, q * (0.12 + 0.8 * k)).addScaledVector(UP, -0.35 + k * 0.17).normalize(); spin(foot, new THREE.Quaternion().setFromUnitVectors(toe, want), 1);
      if (!arms) continue; const sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), pull2 = -wave * q * go * 0.16, hold = V().copy(sh).addScaledVector(F, 0.36 + pull2).addScaledVector(R, -q * 0.1); hold.y = pos.y + 0.06 + Math.max(0, -wave * q) * go * 0.05; const dive = V().copy(sh).addScaledVector(F, 0.3).addScaledVector(UP, -0.45); if (dive.y < pos.y + 0.06) dive.y = pos.y + 0.06; const to = dive.lerp(hold, k); reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], to, V().copy(R).multiplyScalar(q * 0.8).addScaledVector(UP, -0.7).addScaledVector(F, -0.2).normalize()); hand(b, s, V().copy(F).addScaledVector(R, -q * 0.5).addScaledVector(UP, -0.1).normalize(), V().copy(R).multiplyScalar(-q), k);
    }
  }
}
/** turn a hand so that its fingers point along `dir` and the side of the index finger towards `side` */
export function hand(b, s, dir, side, k = 1) {
  const w = b['Wrist' + s]; refresh(w, 1); const P0 = V().setFromMatrixPosition(w.matrixWorld), d = V().setFromMatrixPosition(b['Middle1' + s].matrixWorld).sub(P0).normalize(), a = V().setFromMatrixPosition(b['Index1' + s].matrixWorld).sub(T2.setFromMatrixPosition(b['Pinky1' + s].matrixWorld)), frame = (y, x) => { const z = x.clone().cross(y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(HM.makeBasis(y.clone().cross(z), y, z)); };
  const q = frame(dir.normalize(), side).multiply(frame(d, a).invert()); if (k < 1) q.slerp(HQ.identity(), 1 - k); spin(w, q, 0);
}
const HM = new THREE.Matrix4(), HQ = new THREE.Quaternion();
