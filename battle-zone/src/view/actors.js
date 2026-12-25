import * as THREE from 'three';
import { forward } from '../sim/match.js';
import { KINDS } from '../sim/cars.js'; import { CHARS } from '../sim/config.js';
import { makeGun, detail, openGun, makeShell } from './guns.js'; import { SHELLS, track, shells } from '../sim/reload.js';
import { makeHuman, makeClips } from './humans.js'; import { Gait, hand, reach, spin, wrap } from './gait.js'; import { Shape } from './shape.js'; import { Head } from './heads.js';

const V = () => new THREE.Vector3(), T1 = V(), T2 = V(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), FINE = 26, FQ = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0);

export class Actors {
  /** `near`: how far, in metres, a person keeps every detail */
  constructor(scene, people, near = 16) { this.scene = scene; this.people = people; this.near = near; this.list = new Map(); this.skip = new Map(); this.turn = 0; }
  make(char) { const a = new Actor(this.scene, this.people[char]); a.photo = !!CHARS[char]?.photo; if (this.people[char].head) { a.head = new Head(char, this.people[char].head, a.mesh, a.bones); this.scene.add(a.head.mesh); } return a; }
  sync(players, view, dt, time) {
    this.turn++; let fine = 0;
    for (const p of players) { let a = this.list.get(p.id); if (!a) { this.list.set(p.id, (a = this.make(p.char))); a.skin = p.skin; } const q = view.pos(p), was = this.skip.get(p.id) || 0, far = view.eye ? Math.hypot(q.x - view.eye.x, q.y - view.eye.y, q.z - view.eye.z) : 0; if (far > 55 && p.state === 'ground' && (this.turn + p.id) % 3) { this.skip.set(p.id, was + dt); if (a.root.visible) a.root.position.set(q.x, q.y, q.z); continue; } this.skip.set(p.id, 0); a.near = far < 9 || (far < FINE && fine < 6); if (a.near) fine++; a.update(p, q, dt + was, time, view); // far away a third of the frames is enough
      a.detail(far < this.near ? 0 : far < this.near * 3.2 ? 1 : 2); a.mesh.castShadow = far < 45; if (far > 230) a.root.visible = false; if (a.head) { if (view.eye && far < 40 && a.root.visible) { a.root.updateMatrixWorld(true); a.head.place(view.eye); } else a.head.hide(); } }
  }
  clear() { this.skip.clear(); for (const a of this.list.values()) a.dispose(); this.list.clear(); }
}

/** points along a gun that must stay outside the body: height, length, room around it */
const CLEAR = [[0.02, 0.33, 0.06], [0.03, 0.2, 0.05], [0, 0.02, 0.07], [-0.13, -0.18, 0.05], [0, -0.3, 0.075]], FINGERS = [[-0.057, 0.01, -0.04, 0.032], [-0.076, -0.018, -0.035, 0.032], [-0.066, -0.022, -0.03, 0.032], [-0.05, -0.07, 0.05, 0.03]]; // the closed hand reaches around the grip, towards the body
const CANOPY = new THREE.SphereGeometry(2.3, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1.25, 0.8, 0.8);
{ const p = CANOPY.attributes.position, c = new Float32Array(p.count * 3), u = CANOPY.attributes.uv; for (let i = 0; i < p.count; i++) { const g = Math.floor(u.getX(i) * 10 + 0.01) % 2; c.set(g ? [0.02, 0.03, 0.02] : [0.05, 0.42, 0.1], i * 3); } CANOPY.setAttribute('color', new THREE.BufferAttribute(c, 3)); }

class Actor {
  constructor(scene, kit) {
    this.scene = scene; this.close = true; const h = makeHuman(kit.mesh, kit.rig, kit.material); this.lods = kit.mesh.lods; this.root = h.root; this.root.rotation.order = 'YXZ'; scene.add(this.root); this.bones = h.bones; this.mesh = h.mesh; this.guns = {}; this.aim = 0; this.kick = 0; this.gone = 0; this.swingT = 0;
    this.shape = new Shape(kit.mesh, h.mesh.skeleton, h.bones); this.gait = new Gait(this.root, this.bones, makeClips(kit.mesh, kit.rig), this.shape); this.near = true; this.muzzle = V(); this.gait.play('Idle_Neutral', 0);
  }
  detail(i) { this.close = i === 0; if (this.mesh.geometry !== this.lods[i]) this.mesh.geometry = this.lods[i]; }
  punch() { this.gait.now?.stop(); this.gait.now = null; this.gait.play('Punch_Right', 0.05); this.swingT = 0.45; }
  /** the guns that are not in the hands hang on the back, barrel up beside the head */
  carry(p, on) {
    const b = this.bones, back = (this.backs ||= [null, null]), M = b.Chest.matrixWorld, S = V().setFromMatrixPosition(b.UpperArmR.matrixWorld).sub(T1.setFromMatrixPosition(b.UpperArmL.matrixWorld)).normalize(), U = V().setFromMatrixPosition(b.Neck.matrixWorld).sub(T1.setFromMatrixPosition(b.Torso.matrixWorld)).normalize(), B = V().crossVectors(S, U).normalize(), c = V().setFromMatrixPosition(M); // S right, U up, B out of the back
    [0, 1].forEach(i => {
      const id = on && i !== p.cur ? p.weapons[i]?.id : null; let g = back[i]; if (g && g.userData.id !== id) { g.removeFromParent(); g = back[i] = null; } if (!id) return; if (!g) { g = back[i] = makeGun(id, this.skin); this.scene.add(g); } detail(g, this.close ? 0 : 1);
      const q = i ? -1 : 1, up = V().copy(U).addScaledVector(S, q * 0.30).addScaledVector(B, -0.1).normalize(), z = up.clone().negate(), y = V().copy(S).multiplyScalar(-q).addScaledVector(U, 0).addScaledVector(up, -T1.copy(S).multiplyScalar(-q).dot(up)).normalize(), x = V().crossVectors(y, z); M1.makeBasis(x, y, z); g.quaternion.setFromRotationMatrix(M1);
      g.position.copy(c).addScaledVector(U, -0.08).addScaledVector(S, q * 0.07).addScaledVector(B, 0.12 + i * 0.05); this.shape.pose();
      let most = 0; g.updateMatrixWorld(true); for (const h of [-0.28, -0.12, 0.04, 0.18]) { const d = this.shape.push(T1.set(0, 0, h).applyMatrix4(g.matrixWorld), 0.035, T2, B).length(); if (d > most) most = d; } g.position.addScaledVector(B, Math.min(most, 0.45)); g.updateMatrixWorld(true);
    });
  }
  hold(id) { if (this.shellMesh) this.shellMesh.visible = false; for (const k in this.guns) this.guns[k].visible = k === id; if (!id) return null; if (!this.guns[id]) { this.guns[id] = makeGun(id, this.skin); this.scene.add(this.guns[id]); this.root.userData.guns = this.guns; } detail(this.guns[id], this.close ? 0 : 1); return this.guns[id]; }

  update(p, pos, dt, time, view = {}) {
    if (p.swim) p = Object.assign((this.wet ||= {}), p, { cur: 2, face: p.id === 0 ? p.yaw : undefined }); // both guns on the back
    this.body(p, pos, dt, time, view); const on = this.root.visible && p.alive && p.state === 'ground'; this.root.updateMatrixWorld(true); this.carry(p, on && this.near); if (this.scarf) this.scarf.update(this, on && this.near, dt, p);
  }
  body(p, pos, dt, time, view) {
    const r = this.root, g = this.gait, seen = p.state !== 'plane' && !(view.hide === p.id); r.visible = seen; const gun = seen && p.alive && !p.down && (p.state === 'ground' || (p.state === 'car' && view.car(p).seat > 0)) ? this.hold(p.weapons[p.cur]?.id) : (this.hold(null), null);
    if (p.alive && this.dead) { this.dead = false; this.gone = 0; g.reset(); g.play('Idle_Neutral', 0); }
    if (!p.alive) { r.position.set(pos.x, pos.y, pos.z); if (!this.dead) { this.dead = true; r.rotation.set(0, (this.gait.hip ?? p.yaw) + Math.PI, 0); g.quiet(); g.play('Death', 0.1); } this.gone += dt; g.mix(dt); if (this.gone > 7) r.position.y -= (this.gone - 7) * 0.4; r.visible = seen && this.gone < 11; if (this.chute) this.chute.visible = false; return; }
    if (!seen) { if (this.chute) this.chute.visible = false; g.hip = null; return; }
    if (p.state === 'car') return this.sit(p, pos, gun, dt, time, view.car(p));
    if (p.face !== undefined && p.face !== p.yaw && p.state === 'ground' && !p.down) p = Object.assign((this.turned ||= {}), p, { yaw: p.face, pitch: 0 }); // the player looks round, the body stays
    const f = forward(p.yaw, 0), speed = Math.hypot(p.vx, p.vz); this.swingT = Math.max(0, this.swingT - dt);
    if (p.state !== 'ground' || p.down) {
      this.lean = (this.lean || 0) + ((p.down ? 1.4 : p.state === 'fall' ? 1.25 : 0) - (this.lean || 0)) * Math.min(1, dt * (p.down ? 7 : 3)); const turn = p.yaw + Math.PI, k = this.lean / 1.4; this.yaw = this.yaw === undefined ? turn : this.yaw + wrap(turn - this.yaw) * Math.min(1, dt * 18); g.hip = p.yaw;
      r.position.set(pos.x, pos.y, pos.z); if (p.down) r.position.set(pos.x - f.x * 0.75 * k, pos.y + 0.2 * k, pos.z - f.z * 0.75 * k); r.rotation.set(this.lean, this.yaw, 0); g.quiet(); g.play('Idle_Neutral'); g.mix(dt); r.updateMatrixWorld(true); if (p.down) { if (this.chute) this.chute.visible = false; this.crawl(pos, f, time, speed); } else this.sky(p, pos, f); return;
    }
    if (this.chute) this.chute.visible = false; this.lean = 0;
    if (this.mode === 'show' && this.photo) { this.hold(null); r.position.set(pos.x, pos.y, pos.z); r.rotation.set(0, (this.yaw = p.yaw + Math.PI), 0); return; } // as in the photograph: the pose the body was made in
    const show = this.mode === 'show', busy = p.reloadT > 0 || p.healT > 0, ready = !!gun && (p.ads || time - p.lastShot < 1.6 || (p.crouch && !show)), fight = p.ads || time - p.lastShot < 1.1 || (!!gun && speed < 0.6) || this.swingT > 0; this.yaw = p.yaw + Math.PI;
    g.update(p, pos, { fight, near: this.near, ground: view.ground, arms: !gun && this.swingT <= 0, still: this.swingT > 0 ? 'Punch_Right' : ready ? 'Idle_Gun' : 'Idle_Neutral' }, dt);
    if (gun) { this.raise(ready && !busy, dt); const b = this.bones, blade = -0.42 * this.aim * (1 - (p.lie || 0)); if (blade < -0.01) { spin(b.Chest, Q2.setFromAxisAngle(T2.set(0, 1, 0), blade), 6); spin(b.Neck, Q2.setFromAxisAngle(T2.set(0, 1, 0), -blade), 2); } const across = V().setFromMatrixPosition(b.UpperArmR.matrixWorld).sub(T1.setFromMatrixPosition(b.UpperArmL.matrixWorld)), chest = Math.atan2(-across.z, across.x); this.holdGun(p, gun, dt, time, forward(chest + wrap(p.yaw - chest) * this.aim, 0), busy); } else if (this.swingT <= 0) this.curl(p.swim ? 0.12 : speed > 3 || !p.grounded ? 1.6 : p.crouch ? 1.1 : 0.6);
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
    if (gun) { const busy = p.reloadT > 0 || p.healT > 0, ready = (p.ads || time - p.lastShot < 1.6) && !busy; this.raise(ready, dt); return this.holdGun(p, gun, dt, time, ahead, busy); }
    for (const [s, q] of [['R', 1], ['L', -1]]) {
      const at = bike ? (seat ? L(q * 0.17, 0.98, 0.36) : L(q * 0.315, 1.115, -0.165)) : seat ? V().copy(o).add(T1.set(0, 0.5, 0)).addScaledVector(f, 0.3).addScaledVector(right, q * 0.14) : low ? L(sx + q * 0.16, 0.76, zs - 0.4) : wheel.localToWorld(V().set(q * 0.17, 0.05, 0.05));
      reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], bike ? at : at.addScaledVector(f, -0.05), V().set(right.x * q * 0.6, -1, right.z * q * 0.6).normalize()); for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 2; i < 4; i++) { const w = b[`${n}${i}${s}`]; if (w) w.rotation.x = seat ? 0.4 : 1.1; }
    }
  }

  holdGun(p, gun, dt, time, f, busy) {
    const b = this.bones, seated = p.state === 'car'; this.kick = Math.max(0, this.kick - dt * 9);
    const chest = T1.setFromMatrixPosition(b.Chest.matrixWorld).clone(), right = V().set(-f.z, 0, f.x), a = this.aim, dir = forward(p.yaw, p.pitch), look = V().set(dir.x, dir.y, dir.z);
    // carried: across the front, the stock by the right shoulder and the barrel down to the left; at a run flatter and swinging with the steps
    const g = this.gait, run = seated ? 0 : g.quick * (1 - g.air), beat = seated ? 0 : (g.sway = Math.max(-1, Math.min(1, V().setFromMatrixPosition(b.FootL.matrixWorld).sub(T2.setFromMatrixPosition(b.FootR.matrixWorld)).dot(f) / 0.9))) * g.move;
    const rest = seated ? V().copy(f).multiplyScalar(0.5).addScaledVector(right, -0.22).add(T2.set(0, 1, 0)).normalize() : V().copy(f).multiplyScalar(0.27 + beat * 0.08 * run).addScaledVector(right, -0.86).add(T2.set(0, busy ? 0.5 : 0.42 + beat * 0.08 * run, 0)).normalize(); look.lerp(rest, 1 - a).normalize();
    const x = V().crossVectors(look, T2.set(0, 1, 0)).normalize(), y = V().crossVectors(x, look), z = look.clone().negate(); M1.makeBasis(x, y, z); gun.quaternion.setFromRotationMatrix(M1);
    gun.position.copy(chest).addScaledVector(right, 0.13 + (1 - a) * (0.03 + beat * 0.035 * run)).addScaledVector(look, (0.3 + 0.06 * (p.lie || 0) - 0.13 * (1 - (p.lie || 0)) * !seated) * a - this.kick * 0.06).addScaledVector(f, 0.2 * (1 - a)).add(T2.set(0, (0.19 - 0.075 * (p.lie || 0)) * a - (1 - a) * (0.14 - Math.abs(beat) * 0.025 * run), 0));
    // nothing of the gun goes through the jacket: it is moved forward until it is free
    this.shape.pose(); if (!seated) for (let i = 0; i < 3; i++) { gun.updateMatrixWorld(true); let most = 0; for (const [gy, gz, gr] of a > 0.5 ? CLEAR.slice(2) : CLEAR) { const d = this.shape.push(T1.set(0, gy, gz).applyMatrix4(gun.matrixWorld), gr, T2, f).length(); if (d > most) most = d; } if (a < 0.5) for (const [gx, gy, gz, gr] of FINGERS) { const d = this.shape.push(T1.set(gx, gy, gz).applyMatrix4(gun.matrixWorld), gr, T2, f).length(); if (d > most) most = d; } if (most < 0.003) break; gun.position.addScaledVector(f, most); } gun.updateMatrixWorld(true);
    const sh = V().setFromMatrixPosition(b.UpperArmL.matrixWorld), arm = this.arm ||= sh.distanceTo(T1.setFromMatrixPosition(b.LowerArmL.matrixWorld)) + T1.distanceTo(T2.setFromMatrixPosition(b.WristL.matrixWorld)), low = p.lie || 0, under = v => v.applyMatrix4(gun.matrixWorld).addScaledVector(look, -0.045 - gun.userData.slack * low).addScaledVector(y, -0.04).addScaledVector(x, -0.033);
    const fore = under(gun.userData.fore.clone()), load = this.load(p, gun, fore, { x, y, look, f, right });
    if (p.reloadT <= 0 && !seated) for (let i = 0; i < 3; i++) { const lack = sh.distanceTo(fore) - arm * 0.93; if (lack <= 0 || a > 0.98) break; const to = V().subVectors(sh, fore); to.addScaledVector(f, -to.dot(f)).normalize().multiplyScalar(Math.min(0.12, lack * 1.4) * (1 - a)); gun.position.add(to); fore.add(to); } gun.updateMatrixWorld(true); // a thick vest pushes the gun away: bring it up to the left hand
    if (p.reloadT <= 0) { const along = T1.subVectors(fore, sh).dot(look), off = Math.sqrt(Math.max(0, T1.lengthSq() - along * along)), free = arm * 0.97, back = off < free ? along - Math.sqrt(free * free - off * off) : along; if (back > 0) fore.addScaledVector(look, -Math.min(back, 0.3)); }
    const grip = V().copy(gun.position).addScaledVector(look, -0.07).addScaledVector(y, -0.05).addScaledVector(x, 0.02), out = 1 - 0.75 * low, arm1 = low > 0.6 ? (s, to, pole) => reach(b['UpperArm' + s], b['LowerArm' + s], b['Wrist' + s], to, pole) : (s, to, pole) => g.limb(s, to, pole, false); arm1('R', grip, V().copy(right).multiplyScalar(1.1 - 0.95 * low).add(T2.set(0, -1, 0)).normalize()); arm1('L', fore, V().copy(right).multiplyScalar(-out).add(T2.set(0, -1, 0)).normalize()); // lying down the elbows stand on the ground
    // palms on the gun: the right hand points along the barrel, the left one lies under the fore-end, open to the sky, its fingers going up on the far side
    hand(b, 'R', V().copy(look).addScaledVector(y, 0.12), V().copy(y)); if (load) hand(b, 'L', load.dir, load.side); else hand(b, 'L', V().copy(look).multiplyScalar(0.55).addScaledVector(x, 0.8).addScaledVector(y, 0.2), V().copy(look).multiplyScalar(0.8).addScaledVector(x, -0.55)); this.curl(1.1);
    this.muzzle.copy(gun.userData.muzzle).applyMatrix4(gun.matrixWorld);
  }
  /** loading: moves the point the left hand goes to (and with it the magazine or a shell); gives how the hand is turned, or nothing when it is not loading */
  load(p, gun, fore, { x, y, look, f, right }) {
    const u = gun.userData, on = p.reloadT > 0, lod = this.close ? 0 : 1; if (!on) { if (u.mag?.visible) openGun(gun, false, lod); if (this.shellMesh) this.shellMesh.visible = false; return null; }
    const t = 1 - p.reloadT / p.reloadN, n = SHELLS[u.id], k = n ? shells(u.id, t) : track(t), low = p.lie || 0, wrist = v => v.applyMatrix4(gun.matrixWorld).addScaledVector(x, -0.075).addScaledVector(look, 0.035).addScaledVector(y, -0.02);
    const belt = V().setFromMatrixPosition(this.bones.Hips.matrixWorld).addScaledVector(right, -0.2 - 0.12 * low).addScaledVector(f, 0.13 + 0.25 * low).add(T1.set(0, 0.06 + 0.05 * low, 0)), at = V(), bolt = u.bolt.clone(); bolt.z += k.pull * 0.055;
    if (n) { at.copy(belt).lerp(wrist(u.port.clone().add(T1.set(0, -0.02, 0))), k.port); if (k.port > 0 && k.port < 1) at.addScaledVector(y, -0.05 * Math.sin(k.port * Math.PI)); const s = (this.shellMesh ||= makeShell()); if (!s.parent) this.scene.add(s); s.visible = k.shell && this.root.visible; s.quaternion.copy(gun.quaternion); s.position.copy(at).addScaledVector(x, 0.075).addScaledVector(look, -0.01).addScaledVector(y, 0.045); }
    else {
      openGun(gun, true, lod); const m = u.mag, { axis, hold } = m.userData, off = V().copy(axis).multiplyScalar(0.12 * k.out), free = V().copy(belt).addScaledVector(x, 0.075).addScaledVector(look, -0.035).addScaledVector(y, 0.02); gun.worldToLocal(free).sub(hold); off.lerp(free, k.belt); m.position.copy(off); m.visible = k.shown; at.copy(wrist(hold.clone().add(off)));
    }
    at.lerp(wrist(bolt.add(T1.set(-0.01, 0.02, 0))), k.bolt); fore.lerp(at, k.hand);
    return { dir: V().copy(look).multiplyScalar(0.55 - 0.35 * k.hand).addScaledVector(x, 0.8 + 0.1 * k.hand).addScaledVector(y, 0.2), side: V().copy(look).multiplyScalar(0.8 * (1 - k.hand)).addScaledVector(x, -0.55 * (1 - k.hand)).addScaledVector(y, k.hand) };
  }
  /** the gun goes up to the shoulder and down again with a soft start and a soft end */
  raise(on, dt) { const k = (this.aimT = Math.max(0, Math.min(1, (this.aimT || 0) + (on ? dt / 0.26 : -dt / 0.36)))); this.aim = k * k * (3 - 2 * k); }
  /** close the hands: 0 flat, 1 a fist */
  curl(x) { const D = (this.digits ||= Object.entries(this.bones).filter(([n]) => /^(Index|Middle|Ring|Pinky)[123][LR]$/.test(n)).map(([n, o]) => [o, +n.at(-2), o.quaternion.clone()])); const Th = (this.thumbs ||= Object.entries(this.bones).filter(([n]) => /^Thumb[23][LR]$/.test(n)).map(([, o]) => [o, o.quaternion.clone()])); for (const [o, q] of Th) o.quaternion.copy(q).multiply(FQ.setFromAxisAngle(XA, -0.12 - Math.max(0, x - 0.4) * 0.7)); for (const [o, i, q] of D) if (i === 1) o.quaternion.copy(q).multiply(FQ.setFromAxisAngle(XA, -0.2 - x * 0.62)); else o.rotation.set(-x, 0, 0); }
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
Actor.prototype.dispose = function () { this.shellMesh?.removeFromParent(); for (const g of this.backs || []) g?.removeFromParent(); this.scarf?.dispose(); this.head?.dispose(); this.root.removeFromParent(); this.chute?.removeFromParent(); for (const k in this.guns) this.guns[k].removeFromParent(); this.gait.mixer.stopAllAction(); };
