import * as THREE from 'three';
import { forward } from '../sim/match.js';
import { makeGun } from './guns.js';
import { makeHuman, makeClips } from './humans.js';

const V = () => new THREE.Vector3(), A = V(), B = V(), C = V(), T1 = V(), T2 = V(), T3 = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4();
function swing(bone, from, to) { // rotate a bone in world space so that direction `from` becomes `to`
  Q1.setFromUnitVectors(from, to); bone.getWorldQuaternion(Q2); Q1.multiply(Q2); bone.parent.getWorldQuaternion(Q2).invert(); bone.quaternion.copy(Q2.multiply(Q1)); bone.updateMatrixWorld(true);
}
/** bend a two-bone limb so its end reaches a point, with the elbow or knee towards `pole` */
function reach(upper, lower, end, target, pole) {
  A.setFromMatrixPosition(upper.matrixWorld); B.setFromMatrixPosition(lower.matrixWorld); end.isVector3 ? C.copy(end) : C.setFromMatrixPosition(end.matrixWorld);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, A.distanceTo(target))); T1.subVectors(target, A).normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos)); T2.copy(pole).addScaledVector(T1, -pole.dot(T1)).normalize();
  const knee = T3.copy(A).addScaledVector(T1, cos * l1).addScaledVector(T2, sin * l1), goal = T2.copy(T1).multiplyScalar(d).add(A);
  const e0 = B.clone().sub(A).normalize(), e1 = knee.clone().sub(A).normalize(); const c0 = C.clone().sub(B).normalize().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(e0, e1)), g = goal.clone().sub(knee).normalize();
  swing(upper, e0, e1); swing(lower, c0, g);
}

export class Actors {
  /** `near`: how far, in metres, a person keeps every detail */
  constructor(scene, people, near = 16) { this.scene = scene; this.people = people; this.near = near; this.list = new Map(); this.skip = new Map(); this.turn = 0; }
  make(char) { return new Actor(this.scene, this.people[char]); }
  sync(players, view, dt, time) {
    this.turn++;
    for (const p of players) { let a = this.list.get(p.id); if (!a) { this.list.set(p.id, (a = this.make(p.char))); a.skin = p.skin; } const q = view.pos(p), was = this.skip.get(p.id) || 0, far = view.eye ? Math.hypot(q.x - view.eye.x, q.y - view.eye.y, q.z - view.eye.z) : 0; if (far > 55 && p.state === 'ground' && (this.turn + p.id) % 3) { this.skip.set(p.id, was + dt); if (a.root.visible) a.root.position.set(q.x, q.y, q.z); continue; } this.skip.set(p.id, 0); a.update(p, q, dt + was, time, view); // far away a third of the frames is enough
      a.detail(far < this.near ? 0 : far < this.near * 3.2 ? 1 : 2); a.mesh.castShadow = far < 45; if (far > 230) a.root.visible = false; }
  }
  clear() { this.skip.clear(); for (const a of this.list.values()) a.dispose(); this.list.clear(); }
}

const CANOPY = new THREE.SphereGeometry(2.3, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1.25, 0.8, 0.8);
{ const p = CANOPY.attributes.position, c = new Float32Array(p.count * 3), u = CANOPY.attributes.uv; for (let i = 0; i < p.count; i++) { const g = Math.floor(u.getX(i) * 10 + 0.01) % 2; c.set(g ? [0.02, 0.03, 0.02] : [0.05, 0.42, 0.1], i * 3); } CANOPY.setAttribute('color', new THREE.BufferAttribute(c, 3)); }

class Actor {
  constructor(scene, kit) {
    this.scene = scene; const h = makeHuman(kit.mesh, kit.rig, kit.material); this.lods = kit.mesh.lods; this.root = h.root; this.root.rotation.order = 'YXZ'; scene.add(this.root); this.mixer = new THREE.AnimationMixer(this.root); this.act = {}; this.bones = h.bones; this.mesh = h.mesh; this.guns = {}; this.aim = 0; this.crouch = 0; this.kick = 0; this.gone = 0; this.swingT = 0;
    for (const c of makeClips(kit.mesh, kit.rig)) this.act[c.name] = this.mixer.clipAction(c);
    for (const n of ['Death', 'Punch_Right', 'HitRecieve']) if (this.act[n]) { this.act[n].setLoop(THREE.LoopOnce); this.act[n].clampWhenFinished = true; }
    this.muzzle = V(); this.play('Idle_Neutral', 0);
  }
  detail(i) { if (this.mesh.geometry !== this.lods[i]) this.mesh.geometry = this.lods[i]; }
  play(name, fade = 0.16) { const a = this.act[name]; if (!a || this.now === a) return a; a.reset().fadeIn(fade).play(); this.now?.fadeOut(fade); this.now = a; return a; }
  dispose() { this.root.removeFromParent(); this.chute?.removeFromParent(); this.mixer.stopAllAction(); }
  hold(id) { for (const k in this.guns) this.guns[k].visible = k === id; if (!id) return null; if (!this.guns[id]) { this.guns[id] = makeGun(id, this.skin); this.scene.add(this.guns[id]); this.root.userData.guns = this.guns; } return this.guns[id]; }

  update(p, pos, dt, time, view = {}) {
    const r = this.root, b = this.bones, seen = p.state !== 'plane' && !(view.hide === p.id); r.visible = seen; r.position.set(pos.x, pos.y, pos.z); const gun = seen && p.alive && !p.down && (p.state === 'ground' || (p.state === 'car' && view.car(p).seat > 0)) ? this.hold(p.weapons[p.cur]?.id) : (this.hold(null), null);
    if (p.alive && this.dead) { this.dead = false; this.gone = 0; this.now = null; this.saved = null; this.mixer.stopAllAction(); this.play('Idle_Neutral', 0); }
    if (!p.alive) { if (!this.dead) { this.dead = true; this.play('Death', 0.1); r.rotation.set(0, p.yaw + Math.PI, 0); } this.gone += dt; this.mixer.update(dt); if (this.gone > 7) r.position.y -= (this.gone - 7) * 0.4; r.visible = seen && this.gone < 11; if (this.chute) this.chute.visible = false; return; }
    if (!seen) { if (this.chute) this.chute.visible = false; return; }
    if (p.state === 'car') return this.sit(p, pos, gun, dt, time, view.car(p));
    const air = p.state !== 'ground', turn = p.yaw + Math.PI; this.yaw = this.yaw === undefined ? turn : this.yaw + Math.atan2(Math.sin(turn - this.yaw), Math.cos(turn - this.yaw)) * Math.min(1, dt * 18);
    const f = forward(p.yaw, 0), speed = Math.hypot(p.vx, p.vz), along = p.vx * f.x + p.vz * f.z, side = p.vx * -f.z + p.vz * f.x;
    if (p.down) { const k = (this.lean || 0) / 1.4; r.position.set(pos.x - f.x * 0.75 * k, pos.y + 0.2 * k, pos.z - f.z * 0.75 * k); }
    r.rotation.set(p.state === 'fall' || p.down ? (this.lean = (this.lean || 0) + ((p.down ? 1.4 : 1.25) - (this.lean || 0)) * Math.min(1, dt * (p.down ? 7 : 3))) : (this.lean = (this.lean || 0) * Math.max(0, 1 - dt * 6)), this.yaw, 0);

    if (air || p.down) this.play('Idle_Neutral');
    else if (this.swingT > 0) this.swingT -= dt;
    else if (speed < 0.6) this.play(gun ? 'Idle_Gun' : 'Idle_Neutral');
    else { const n = Math.abs(side) > Math.abs(along) * 1.2 ? (side > 0 ? 'Run_Right' : 'Run_Left') : along < -0.5 ? 'Run_Back' : speed < 2.2 ? 'Walk' : 'Run', a = this.play(n); a.timeScale = n === 'Walk' ? speed / 1.6 : Math.max(0.55, speed / 5.4); }
    // the mixer skips values that did not change, so undo last frame's limb bending first
    if (this.saved) for (const [o, q, v] of this.saved) { o.quaternion.copy(q); o.position.copy(v); }
    this.mixer.update(dt);
    this.saved ||= this.limbs();
    for (const [o, q, v] of this.saved) { q.copy(o.quaternion); v.copy(o.position); }

    this.crouch += ((p.crouch && !p.down ? 1 : 0) - this.crouch) * Math.min(1, dt * 10); r.updateMatrixWorld(true);
    if (this.crouch > 0.02 && !air) { // no crouch clip in the model: lower the body and bend the knees to the feet
      const legs = ['L', 'R'].map(s => { const foot = b['Foot' + s]; return { s, foot, at: V().setFromMatrixPosition(foot.matrixWorld), turn: foot.getWorldQuaternion(new THREE.Quaternion()) }; });
      b.Body.position.copy(b.Body.parent.worldToLocal(V().setFromMatrixPosition(b.Body.matrixWorld).add(T1.set(0, -0.46 * this.crouch, 0)))); b.Body.updateMatrixWorld(true);
      for (const l of legs) { reach(b['UpperLeg' + l.s], b['LowerLeg' + l.s], l.foot, l.at, V().set(f.x, 0.15, f.z)); l.foot.quaternion.copy(b['LowerLeg' + l.s].getWorldQuaternion(Q2).invert().multiply(l.turn)); l.foot.updateMatrixWorld(true); }
    }
    if (air) this.sky(p, pos, f); else if (this.chute) this.chute.visible = false;
    if (gun) this.holdGun(p, gun, dt, time, f); else if (p.down) this.crawl(pos, f, time, speed);
  }
  /** knocked down: on the belly, pulling forward with the arms */
  crawl(pos, f, time, speed) {
    const b = this.bones, right = V().set(-f.z, 0, f.x);
    for (const [s, q] of [['R', 1], ['L', -1]]) { const w = Math.sin(time * 4 + (q > 0 ? 0 : Math.PI)) * Math.min(1, speed) * 0.17, sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), at = sh.clone().addScaledVector(f, 0.34 + w).addScaledVector(right, q * 0.1); at.y = pos.y + 0.07; reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], at, V().set(right.x * q, 0.25, right.z * q)); }
  }
  /** in a jeep: hips on the seat, feet on the floor, and the driver's hands on the wheel */
  sit(p, pos, gun, dt, time, { yaw, pitch, roll, seat, wheel }) {
    const r = this.root, b = this.bones, off = seat ? Math.max(-1.3, Math.min(1.3, Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)))) : 0, body = yaw + (gun ? off : 0), f = forward(yaw, 0), right = V().set(-f.z, 0, f.x), g = forward(body, 0); this.yaw = body + Math.PI; this.lean = 0; this.crouch = 1; if (this.chute) this.chute.visible = false;
    r.rotation.set(-pitch, this.yaw, -roll); this.play('Idle_Neutral'); if (this.saved) for (const [o, q, v] of this.saved) { o.quaternion.copy(q); o.position.copy(v); } this.mixer.update(dt); this.saved ||= this.limbs(); for (const [o, q, v] of this.saved) { q.copy(o.quaternion); v.copy(o.position); } r.updateMatrixWorld(true);
    const hip = V().setFromMatrixPosition(b.Body.matrixWorld); b.Body.position.copy(b.Body.parent.worldToLocal(hip.add(T1.set(0, pos.y + 0.34 - hip.y, 0)))); b.Body.updateMatrixWorld(true);
    for (const [s, q] of [['R', 1], ['L', -1]]) { const foot = b['Foot' + s], turn = foot.getWorldQuaternion(new THREE.Quaternion()), at = V().set(pos.x, pos.y + 0.1, pos.z).addScaledVector(f, seat > 1 ? 0.42 : 0.5).addScaledVector(right, q * 0.13); reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, at, V().set(f.x + right.x * q * 0.15, 1, f.z + right.z * q * 0.15)); foot.quaternion.copy(b['LowerLeg' + s].getWorldQuaternion(Q2).invert().multiply(turn)); foot.updateMatrixWorld(true); }
    if (gun) return this.holdGun(p, gun, dt, time, g);
    for (const [s, q] of [['R', 1], ['L', -1]]) { const at = seat ? V().set(pos.x, pos.y + 0.5, pos.z).addScaledVector(f, 0.3).addScaledVector(right, q * 0.14) : wheel.localToWorld(V().set(q * 0.17, 0.05, 0.05)); reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], at.addScaledVector(f, -0.05), V().set(right.x * q * 0.6, -1, right.z * q * 0.6).normalize()); for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 2; i < 4; i++) { const o = b[`${n}${i}${s}`]; if (o) o.rotation.x = seat ? 0.4 : 1.1; } }
  }
  limbs() { return Object.values(this.bones).filter(o => /Body|Arm|Leg|Foot|Wrist|[1-4][LR]$/.test(o.name)).map(o => [o, new THREE.Quaternion(), V()]); }

  holdGun(p, gun, dt, time, f) {
    const b = this.bones, seated = p.state === 'car', ready = p.ads || time - p.lastShot < 1.6 || (p.crouch && !seated) || (this.mode === 'show' || seated ? false : Math.hypot(p.vx, p.vz) < 0.6), busy = p.reloadT > 0 || p.healT > 0; this.aim += ((ready && !busy ? 1 : 0) - this.aim) * Math.min(1, dt * 12); this.kick = Math.max(0, this.kick - dt * 9);
    const chest = T1.setFromMatrixPosition(b.Chest.matrixWorld).clone(), right = V().set(-f.z, 0, f.x), a = this.aim, dir = forward(p.yaw, p.pitch), look = V().set(dir.x, dir.y, dir.z);
    const rest = seated ? V().copy(f).multiplyScalar(0.5).addScaledVector(right, -0.22).add(T2.set(0, 1, 0)).normalize() : V().copy(f).multiplyScalar(0.62).addScaledVector(right, -0.72).add(T2.set(0, busy ? 0.1 : -0.3, 0)).normalize(); look.lerp(rest, 1 - a).normalize();
    const x = V().crossVectors(look, T2.set(0, 1, 0)).normalize(), y = V().crossVectors(x, look), z = look.clone().negate(); M1.makeBasis(x, y, z); gun.quaternion.setFromRotationMatrix(M1);
    gun.position.copy(chest).addScaledVector(right, 0.13 + (1 - a) * 0.05).addScaledVector(look, 0.27 * a + 0.13 - this.kick * 0.06).add(T2.set(0, 0.075 * a - (1 - a) * 0.1, 0)); gun.updateMatrixWorld(true);
    const grip = V().copy(gun.position).addScaledVector(look, -0.07).addScaledVector(y, -0.05), down = V().set(right.x * 0.55, -1, right.z * 0.55).normalize(); reach(b.UpperArmR, b.LowerArmR, b.WristR, grip, down);
    const fore = p.reloadT > 0 ? V().set(0, -0.15 - Math.abs(Math.sin(time * 5)) * 0.16, -0.12) : gun.userData.fore.clone(); fore.applyMatrix4(gun.matrixWorld).addScaledVector(look, -0.06).addScaledVector(y, -0.045).addScaledVector(right, -0.03); reach(b.UpperArmL, b.LowerArmL, b.WristL, fore, V().set(-right.x * 0.7, -1, -right.z * 0.7).normalize());
    for (const [s, q] of [['R', 1], ['L', 1]]) for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 2; i < 4; i++) { const o = b[`${n}${i}${s}`]; if (o) o.rotation.x = 1.1 * q; }
    this.muzzle.copy(gun.userData.muzzle).applyMatrix4(gun.matrixWorld);
  }
  sky(p, pos, f) {
    const b = this.bones, right = V().set(-f.z, 0, f.x), open = p.state === 'chute';
    for (const [s, q] of [['R', 1], ['L', -1]]) { const sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), t = open ? sh.clone().addScaledVector(right, q * 0.16).add(T2.set(0, 0.5, 0)) : sh.clone().addScaledVector(right, q * 0.42).addScaledVector(f, 0.2).add(T2.set(0, 0.16, 0)); reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], t, open ? f.x !== undefined && V().set(right.x * q, 0, right.z * q) : V().set(0, 1, 0)); }
    if (!this.chute) {
      const g = new THREE.Group(), c = new THREE.Mesh(CANOPY, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })); c.position.y = 3.6; c.castShadow = true; g.add(c);
      const l = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; l.push(Math.sign(Math.cos(a)) * 0.2, 1.9, 0, Math.cos(a) * 2.75, 4.05, Math.sin(a) * 1.75); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x222222 }))); this.chute = g; this.scene.add(g);
    }
    this.chute.visible = open; this.chute.position.set(pos.x, pos.y, pos.z); this.chute.rotation.y = p.yaw;
  }
}
Actor.prototype.dispose = function () { this.root.removeFromParent(); this.chute?.removeFromParent(); for (const k in this.guns) this.guns[k].removeFromParent(); this.mixer.stopAllAction(); };
