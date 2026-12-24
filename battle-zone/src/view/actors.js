import * as THREE from 'three';
import { forward } from '../sim/match.js';
import { KINDS } from '../sim/cars.js';
import { makeGun } from './guns.js';
import { makeHuman, makeClips } from './humans.js'; import { Gait, hand, reach, spin, wrap } from './gait.js';

const V = () => new THREE.Vector3(), T1 = V(), T2 = V(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), FINE = 26;

export class Actors {
  /** `near`: how far, in metres, a person keeps every detail */
  constructor(scene, people, near = 16) { this.scene = scene; this.people = people; this.near = near; this.list = new Map(); this.skip = new Map(); this.turn = 0; }
  make(char) { return new Actor(this.scene, this.people[char]); }
  sync(players, view, dt, time) {
    this.turn++; let fine = 0;
    for (const p of players) { let a = this.list.get(p.id); if (!a) { this.list.set(p.id, (a = this.make(p.char))); a.skin = p.skin; } const q = view.pos(p), was = this.skip.get(p.id) || 0, far = view.eye ? Math.hypot(q.x - view.eye.x, q.y - view.eye.y, q.z - view.eye.z) : 0; if (far > 55 && p.state === 'ground' && (this.turn + p.id) % 3) { this.skip.set(p.id, was + dt); if (a.root.visible) a.root.position.set(q.x, q.y, q.z); continue; } this.skip.set(p.id, 0); a.near = far < 9 || (far < FINE && fine < 6); if (a.near) fine++; a.update(p, q, dt + was, time, view); // far away a third of the frames is enough
      a.detail(far < this.near ? 0 : far < this.near * 3.2 ? 1 : 2); a.mesh.castShadow = far < 45; if (far > 230) a.root.visible = false; }
  }
  clear() { this.skip.clear(); for (const a of this.list.values()) a.dispose(); this.list.clear(); }
}

const CANOPY = new THREE.SphereGeometry(2.3, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1.25, 0.8, 0.8);
{ const p = CANOPY.attributes.position, c = new Float32Array(p.count * 3), u = CANOPY.attributes.uv; for (let i = 0; i < p.count; i++) { const g = Math.floor(u.getX(i) * 10 + 0.01) % 2; c.set(g ? [0.02, 0.03, 0.02] : [0.05, 0.42, 0.1], i * 3); } CANOPY.setAttribute('color', new THREE.BufferAttribute(c, 3)); }

class Actor {
  constructor(scene, kit) {
    this.scene = scene; const h = makeHuman(kit.mesh, kit.rig, kit.material); this.lods = kit.mesh.lods; this.root = h.root; this.root.rotation.order = 'YXZ'; scene.add(this.root); this.bones = h.bones; this.mesh = h.mesh; this.guns = {}; this.aim = 0; this.kick = 0; this.gone = 0; this.swingT = 0;
    this.gait = new Gait(this.root, this.bones, makeClips(kit.mesh, kit.rig)); this.near = true; this.muzzle = V(); this.gait.play('Idle_Neutral', 0);
  }
  detail(i) { if (this.mesh.geometry !== this.lods[i]) this.mesh.geometry = this.lods[i]; }
  punch() { this.gait.now?.stop(); this.gait.now = null; this.gait.play('Punch_Right', 0.05); this.swingT = 0.45; }
  hold(id) { for (const k in this.guns) this.guns[k].visible = k === id; if (!id) return null; if (!this.guns[id]) { this.guns[id] = makeGun(id, this.skin); this.scene.add(this.guns[id]); this.root.userData.guns = this.guns; } return this.guns[id]; }

  update(p, pos, dt, time, view = {}) {
    const r = this.root, g = this.gait, seen = p.state !== 'plane' && !(view.hide === p.id); r.visible = seen; const gun = seen && p.alive && !p.down && (p.state === 'ground' || (p.state === 'car' && view.car(p).seat > 0)) ? this.hold(p.weapons[p.cur]?.id) : (this.hold(null), null);
    if (p.alive && this.dead) { this.dead = false; this.gone = 0; g.reset(); g.play('Idle_Neutral', 0); }
    if (!p.alive) { r.position.set(pos.x, pos.y, pos.z); if (!this.dead) { this.dead = true; r.rotation.set(0, (this.gait.hip ?? p.yaw) + Math.PI, 0); g.quiet(); g.play('Death', 0.1); } this.gone += dt; g.mix(dt); if (this.gone > 7) r.position.y -= (this.gone - 7) * 0.4; r.visible = seen && this.gone < 11; if (this.chute) this.chute.visible = false; return; }
    if (!seen) { if (this.chute) this.chute.visible = false; g.hip = null; return; }
    if (p.state === 'car') return this.sit(p, pos, gun, dt, time, view.car(p));
    const f = forward(p.yaw, 0), speed = Math.hypot(p.vx, p.vz); this.swingT = Math.max(0, this.swingT - dt);
    if (p.state !== 'ground' || p.down) {
      this.lean = (this.lean || 0) + ((p.down ? 1.4 : p.state === 'fall' ? 1.25 : 0) - (this.lean || 0)) * Math.min(1, dt * (p.down ? 7 : 3)); const turn = p.yaw + Math.PI, k = this.lean / 1.4; this.yaw = this.yaw === undefined ? turn : this.yaw + wrap(turn - this.yaw) * Math.min(1, dt * 18); g.hip = p.yaw;
      r.position.set(pos.x, pos.y, pos.z); if (p.down) r.position.set(pos.x - f.x * 0.75 * k, pos.y + 0.2 * k, pos.z - f.z * 0.75 * k); r.rotation.set(this.lean, this.yaw, 0); g.quiet(); g.play('Idle_Neutral'); g.mix(dt); r.updateMatrixWorld(true); if (p.down) { if (this.chute) this.chute.visible = false; this.crawl(pos, f, time, speed); } else this.sky(p, pos, f); return;
    }
    if (this.chute) this.chute.visible = false; this.lean = 0;
    const show = this.mode === 'show', busy = p.reloadT > 0 || p.healT > 0, ready = !!gun && (p.ads || time - p.lastShot < 1.6 || p.crouch || (!show && speed < 0.6)), fight = p.ads || time - p.lastShot < 1.1 || (!!gun && speed < 0.6) || this.swingT > 0; this.yaw = p.yaw + Math.PI;
    g.update(p, pos, { fight, near: this.near, ground: view.ground, arms: !gun && this.swingT <= 0, still: this.swingT > 0 ? 'Punch_Right' : gun ? 'Idle_Gun' : 'Idle_Neutral' }, dt);
    if (gun) { this.aim += ((ready && !busy ? 1 : 0) - this.aim) * Math.min(1, dt * 12); const chest = g.chestYaw() + (show ? 0 : 0.12); this.holdGun(p, gun, dt, time, forward(chest + wrap(p.yaw - chest) * this.aim, 0), busy); } else if (this.swingT <= 0) this.curl(speed > 3 || p.crouch ? 1.15 : 0.8);
  }
  /** knocked down: on the belly, pulling forward with the arms */
  crawl(pos, f, time, speed) {
    const b = this.bones, right = V().set(-f.z, 0, f.x);
    for (const [s, q] of [['R', 1], ['L', -1]]) { const w = Math.sin(time * 4 + (q > 0 ? 0 : Math.PI)) * Math.min(1, speed) * 0.17, sh = V().setFromMatrixPosition(b['UpperArm' + s].matrixWorld), at = sh.clone().addScaledVector(f, 0.34 + w).addScaledVector(right, q * 0.1); at.y = pos.y + 0.07; reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], at, V().set(right.x * q, 0.25, right.z * q)); }
  }
  /** in a vehicle: hips on the seat, feet on the floor or the pegs, and the driver's hands on the wheel or the bars */
  sit(p, pos, gun, dt, time, { kind = 'jeep', yaw, pitch, roll, seat, wheel, car, at: [, , zs] = [0, 0, 0] }) {
    const r = this.root, b = this.bones, bike = kind === 'bike', low = kind === 'super', off = seat ? Math.max(-1.3, Math.min(1.3, Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)))) : 0, body = yaw + (gun ? off : 0), f = forward(yaw, 0), right = V().set(-f.z, 0, f.x), ahead = forward(body, 0), back = (bike ? (seat ? -0.12 : -0.42) : low ? 0.62 : 0.05) * (gun ? 0.3 : 1); this.yaw = body + Math.PI; this.lean = 0; if (this.chute) this.chute.visible = false;
    const here = car ? car.localToWorld(T2.set(KINDS[kind].seats[seat][0], KINDS[kind].seats[seat][1], zs)) : pos; r.position.set(here.x, here.y, here.z); r.rotation.set(-pitch - back, this.yaw, -roll); const g = this.gait, o = V().copy(r.position); g.hip = body; g.quiet(); g.play('Idle_Neutral'); g.mix(dt); r.updateMatrixWorld(true);
    const hip = V().setFromMatrixPosition(b.Body.matrixWorld); b.Body.position.copy(b.Body.parent.worldToLocal(hip.copy(o).add(T1.set(0, 0.34, 0)))); b.Body.updateMatrixWorld(true); const L = (x, y, z, w = V()) => (car ? car.localToWorld(w.set(x, y, z)) : w.set(0, 0, 0)), sx = car ? KINDS[kind].seats[seat][0] : 0;
    if (bike || low) { const nod = (bike ? (seat ? -0.1 : -0.36) : 0.6) * (gun ? 0.3 : 1); spin(b.Neck, new THREE.Quaternion().setFromAxisAngle(right, nod * -0.5), 2); spin(b.Head, new THREE.Quaternion().setFromAxisAngle(right, nod * -0.5), 1); }
    for (const [s, q] of [['R', 1], ['L', -1]]) {
      const foot = b['Foot' + s], turn = foot.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(right, back)), at = bike ? L(q * 0.2, seat ? 0.5 : 0.41, seat ? 0.62 : 0.24) : low ? L(sx + q * 0.11, 0.24, zs - 0.8) : V().copy(o).addScaledVector(f, seat > 1 ? 0.42 : 0.5).addScaledVector(right, q * 0.13).add(T1.set(0, 0.1, 0)), out = bike ? 0.35 : 0.15;
      reach(b['UpperLeg' + s], b['LowerLeg' + s], foot, at, V().set(f.x + right.x * q * out, bike ? 0.6 : 1, f.z + right.z * q * out).normalize()); foot.quaternion.copy(b['LowerLeg' + s].getWorldQuaternion(Q2).invert().multiply(turn)); foot.updateMatrixWorld(true);
    }
    if (gun) { const busy = p.reloadT > 0 || p.healT > 0, ready = (p.ads || time - p.lastShot < 1.6) && !busy; this.aim += ((ready ? 1 : 0) - this.aim) * Math.min(1, dt * 12); return this.holdGun(p, gun, dt, time, ahead, busy); }
    for (const [s, q] of [['R', 1], ['L', -1]]) {
      const at = bike ? (seat ? L(q * 0.17, 0.98, 0.36) : L(q * 0.315, 1.115, -0.165)) : seat ? V().copy(o).add(T1.set(0, 0.5, 0)).addScaledVector(f, 0.3).addScaledVector(right, q * 0.14) : low ? L(sx + q * 0.16, 0.76, zs - 0.4) : wheel.localToWorld(V().set(q * 0.17, 0.05, 0.05));
      reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], bike ? at : at.addScaledVector(f, -0.05), V().set(right.x * q * 0.6, -1, right.z * q * 0.6).normalize()); for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 2; i < 4; i++) { const w = b[`${n}${i}${s}`]; if (w) w.rotation.x = seat ? 0.4 : 1.1; }
    }
  }

  holdGun(p, gun, dt, time, f, busy) {
    const b = this.bones, seated = p.state === 'car'; this.kick = Math.max(0, this.kick - dt * 9);
    const chest = T1.setFromMatrixPosition(b.Chest.matrixWorld).clone(), right = V().set(-f.z, 0, f.x), a = this.aim, dir = forward(p.yaw, p.pitch), look = V().set(dir.x, dir.y, dir.z);
    const rest = seated ? V().copy(f).multiplyScalar(0.5).addScaledVector(right, -0.22).add(T2.set(0, 1, 0)).normalize() : V().copy(f).multiplyScalar(0.62).addScaledVector(right, -0.72).add(T2.set(0, busy ? 0.1 : -0.3, 0)).normalize(); look.lerp(rest, 1 - a).normalize();
    const x = V().crossVectors(look, T2.set(0, 1, 0)).normalize(), y = V().crossVectors(x, look), z = look.clone().negate(); M1.makeBasis(x, y, z); gun.quaternion.setFromRotationMatrix(M1);
    gun.position.copy(chest).addScaledVector(right, 0.13 + (1 - a) * 0.05).addScaledVector(look, 0.17 * a + 0.13 - this.kick * 0.06).add(T2.set(0, 0.19 * a - (1 - a) * 0.06, 0)); gun.updateMatrixWorld(true);
    const grip = V().copy(gun.position).addScaledVector(look, -0.07).addScaledVector(y, -0.05), down = V().set(right.x * 0.55, -1, right.z * 0.55).normalize(); reach(b.UpperArmR, b.LowerArmR, b.WristR, grip, down);
    const fore = p.reloadT > 0 ? V().set(0, -0.15 - Math.abs(Math.sin(time * 5)) * 0.16, -0.12) : gun.userData.fore.clone(); fore.applyMatrix4(gun.matrixWorld).addScaledVector(look, -0.06).addScaledVector(y, -0.045).addScaledVector(right, -0.03); const sh = V().setFromMatrixPosition(b.UpperArmL.matrixWorld), arm = this.arm ||= sh.distanceTo(T1.setFromMatrixPosition(b.LowerArmL.matrixWorld)) + T1.distanceTo(T2.setFromMatrixPosition(b.WristL.matrixWorld)); if (p.reloadT <= 0) for (let i = 0; i < 12 && sh.distanceTo(fore) > arm * 0.97; i++) fore.addScaledVector(look, -0.025); reach(b.UpperArmL, b.LowerArmL, b.WristL, fore, V().set(-right.x * 0.7, -1, -right.z * 0.7).normalize());
    // palms on the gun: the right hand points along the barrel, the left one lies under the fore-end
    hand(b, 'R', V().copy(look).addScaledVector(y, 0.12), V().copy(y)); if (p.reloadT <= 0) hand(b, 'L', V().copy(look).addScaledVector(right, 0.35).addScaledVector(y, 0.25), V().copy(right).addScaledVector(y, 0.5)); this.curl(1.1);
    this.muzzle.copy(gun.userData.muzzle).applyMatrix4(gun.matrixWorld);
  }
  curl(x) { for (const s of 'LR') for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 2; i < 4; i++) { const o = this.bones[`${n}${i}${s}`]; if (o) o.rotation.x = x; } }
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
Actor.prototype.dispose = function () { this.root.removeFromParent(); this.chute?.removeFromParent(); for (const k in this.guns) this.guns[k].removeFromParent(); this.gait.mixer.stopAllAction(); };
