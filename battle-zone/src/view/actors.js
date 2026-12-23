import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { forward } from '../sim/match.js';
import { makeGun } from './guns.js';

// clothes per character: material name -> [colour, camouflage strength]
const SKIN = 0x9c6a48;
const LOOK = {
  rudra: { model: 'adventurer', c: { Black: [0x17191a], Grey: [0x3a3d3f], Brown2: [0x2b2f2a, 0.5], Brown: [0x1c1f1d], Green: [0x1d2420, 0.5], LightGreen: [0x2c5a35, 0.3], Skin: [SKIN], Eyebrows: [0x120d0a], Eye: [0x0c0a09], Hair: [0x15100d], Gold: [0x39d060] } },
  eagle: { model: 'adventurer', c: { Black: [0x3a2c1f], Grey: [0x5b4a36], Brown2: [0x7d6c4c, 0.7], Brown: [0x4a3c28], Green: [0x86744f, 0.8], LightGreen: [0x8a6a34, 0.3], Skin: [0x7a4d33], Eyebrows: [0x15100c], Eye: [0x0c0a09], Hair: [0x221712], Gold: [0xc98a2b] } },
  bagha: { model: 'adventurer', c: { Black: [0x16181c], Grey: [0x4c525a], Brown2: [0x3d4450, 0.5], Brown: [0x23272f], Green: [0x2c3f5c, 0.7], LightGreen: [0x9c5426, 0.3], Skin: [0x6f452d], Eyebrows: [0x0f0b09], Eye: [0x0c0a09], Hair: [0x0f0c0a], Gold: [0xd96d1f] } },
  maya: { model: 'hooded_adventurer', c: { Black: [0x1a1c22, 0.3], LightBrown: [0x5b2740, 0.4], DarkBrown: [0x2b2028], Brown: [0x8c5a40], Brown2: [0x3a2a26], Skin: [0x9a6848], Gold: [0xc9a24a], Metal: [0x7d8288], White: [0xe8e4de], Metal_Dark: [0x333333] } },
};

/** join a model into one smooth, vertex-coloured skinned mesh: one draw call per person */
function prepare(gltf, look) {
  const root = gltf.scene; root.updateMatrixWorld(true); let base = null; const geos = [], drop = [], fix = new THREE.Matrix4(), v = new THREE.Vector3(), si = new THREE.Vector4(), sw = new THREE.Vector4();
  root.traverse(o => {
    if (!o.isMesh) return; drop.push(o); if (!o.isSkinnedMesh || /Sword/i.test(o.name + o.parent.name)) return;
    base ||= o; const name = o.material.name, [hex, camo = 0] = look.c[name] || [0x777777]; const g = o.geometry, n = g.attributes.position.count, P = new Float32Array(n * 3), J = new Uint16Array(n * 4), Wt = new Float32Array(n * 4), C = new Float32Array(n * 3), K = new Float32Array(n), col = new THREE.Color(hex);
    const map = o.skeleton.bones.map(q => base.skeleton.bones.indexOf(q));
    fix.copy(base.skeleton.boneInverses[map[0]]).invert().multiply(o.skeleton.boneInverses[0]).multiply(o.bindMatrix); // quantised models keep their scale in the inverse bind matrix
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(fix); v.toArray(P, i * 3); si.fromBufferAttribute(g.attributes.skinIndex, i); sw.fromBufferAttribute(g.attributes.skinWeight, i); const s = sw.x + sw.y + sw.z + sw.w || 1; [si.x, si.y, si.z, si.w].forEach((q, k) => { J[i * 4 + k] = Math.max(0, map[q]); }); [sw.x, sw.y, sw.z, sw.w].forEach((q, k) => { Wt[i * 4 + k] = q / s; }); col.toArray(C, i * 3); K[i] = camo; }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); r.setAttribute('skinWeight', new THREE.BufferAttribute(Wt, 4)); r.setAttribute('color', new THREE.BufferAttribute(C, 3)); r.setAttribute('camo', new THREE.BufferAttribute(K, 1)); r.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index.array), 1)); geos.push(r);
  });
  const g = mergeGeometries(geos); smoothByPosition(g);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float camo; varying float vC; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = camo; vO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vC; varying vec3 vO; float hh(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y), mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float sc = SCALE; float a = nn(vO * sc * 9.), b = nn(vO * sc * 17. + 4.), fine = nn(vO * sc * 240.);
      diffuseColor.rgb *= 1. + vC * ((step(.55, a) * .75) - step(.6, b) * .45); diffuseColor.rgb *= .84 + fine * .3;`.replace('SCALE', g.userData.scale));
  };
  const mesh = new THREE.SkinnedMesh(g, mat); mesh.name = 'Person'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  const holder = new THREE.Group(); holder.name = 'holder'; root.add(holder); holder.add(mesh); for (const o of drop) o.removeFromParent(); mesh.bind(base.skeleton, new THREE.Matrix4());
  return { root, clips: gltf.animations };
}
function smoothByPosition(g) {
  const p = g.attributes.position, idx = g.index.array, m = new Map(), id = new Uint32Array(p.count); g.computeBoundingBox(); const size = g.boundingBox.max.y - g.boundingBox.min.y, big = Math.max(size, g.boundingBox.max.z - g.boundingBox.min.z), q = 4000 / big; g.userData.scale = (1.8 / big).toFixed(5);
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * q)},${Math.round(p.getY(i) * q)},${Math.round(p.getZ(i) * q)}`; if (!m.has(k)) m.set(k, m.size); id[i] = m.get(k); }
  const N = Array.from({ length: m.size }, () => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) { a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]); c.fromBufferAttribute(p, idx[i + 2]); b.sub(a); c.sub(a); b.cross(c); for (let k = 0; k < 3; k++) N[id[idx[i + k]]].add(b); }
  const n = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) a.copy(N[id[i]]).normalize().toArray(n, i * 3); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}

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
  constructor(scene, models) { this.scene = scene; this.kits = {}; this.models = models; this.list = new Map(); }
  kit(char) { if (!this.kits[char]) { const l = LOOK[char], g = this.models[l.model]; this.kits[char] = prepare({ scene: cloneSkinned(g.scene), animations: g.animations }, l); } return this.kits[char]; }
  make(char) { return new Actor(this.scene, this.kit(char)); }
  sync(players, view, dt, time) {
    for (const p of players) { let a = this.list.get(p.id); if (!a) this.list.set(p.id, (a = this.make(p.char))); const q = view.pos(p), far = view.eye ? Math.hypot(q.x - view.eye.x, q.y - view.eye.y, q.z - view.eye.z) : 0; a.update(p, q, dt, time, view); if (a.mesh) a.mesh.castShadow = far < 45; if (far > 230) a.root.visible = false; }
  }
  clear() { for (const a of this.list.values()) a.dispose(); this.list.clear(); }
}

const CANOPY = new THREE.SphereGeometry(2.3, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1.25, 0.8, 0.8);
{ const p = CANOPY.attributes.position, c = new Float32Array(p.count * 3), u = CANOPY.attributes.uv; for (let i = 0; i < p.count; i++) { const g = Math.floor(u.getX(i) * 10 + 0.01) % 2; c.set(g ? [0.02, 0.03, 0.02] : [0.05, 0.42, 0.1], i * 3); } CANOPY.setAttribute('color', new THREE.BufferAttribute(c, 3)); }

class Actor {
  constructor(scene, kit) {
    this.scene = scene; this.root = cloneSkinned(kit.root); this.root.rotation.order = 'YXZ'; scene.add(this.root); this.mixer = new THREE.AnimationMixer(this.root); this.act = {}; this.bones = {}; this.mesh = null; this.guns = {}; this.aim = 0; this.crouch = 0; this.kick = 0; this.gone = 0; this.swingT = 0;
    this.root.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) this.mesh = o; });
    for (const c of kit.clips) this.act[c.name.split('|').pop()] = this.mixer.clipAction(c);
    for (const n of ['Death', 'Punch_Right', 'HitRecieve']) if (this.act[n]) { this.act[n].setLoop(THREE.LoopOnce); this.act[n].clampWhenFinished = true; }
    this.muzzle = V(); this.play('Idle_Neutral', 0);
  }
  play(name, fade = 0.16) { const a = this.act[name]; if (!a || this.now === a) return a; a.reset().fadeIn(fade).play(); this.now?.fadeOut(fade); this.now = a; return a; }
  dispose() { this.root.removeFromParent(); this.chute?.removeFromParent(); this.mixer.stopAllAction(); }
  hold(id) { for (const k in this.guns) this.guns[k].visible = k === id; if (!id) return null; if (!this.guns[id]) { this.guns[id] = makeGun(id); this.scene.add(this.guns[id]); this.root.userData.guns = this.guns; } return this.guns[id]; }

  update(p, pos, dt, time, view = {}) {
    const r = this.root, b = this.bones, seen = p.state !== 'plane' && !(view.hide === p.id); r.visible = seen; r.position.set(pos.x, pos.y, pos.z); const gun = seen && p.alive && p.state === 'ground' ? this.hold(p.weapons[p.cur]?.id) : (this.hold(null), null);
    if (p.alive && this.dead) { this.dead = false; this.gone = 0; this.now = null; this.saved = null; this.mixer.stopAllAction(); this.play('Idle_Neutral', 0); }
    if (!p.alive) { if (!this.dead) { this.dead = true; this.play('Death', 0.1); r.rotation.set(0, p.yaw + Math.PI, 0); } this.gone += dt; this.mixer.update(dt); if (this.gone > 7) r.position.y -= (this.gone - 7) * 0.4; r.visible = seen && this.gone < 11; if (this.chute) this.chute.visible = false; return; }
    if (!seen) { if (this.chute) this.chute.visible = false; return; }
    const air = p.state !== 'ground', turn = p.yaw + Math.PI; this.yaw = this.yaw === undefined ? turn : this.yaw + Math.atan2(Math.sin(turn - this.yaw), Math.cos(turn - this.yaw)) * Math.min(1, dt * 18);
    const f = forward(p.yaw, 0), speed = Math.hypot(p.vx, p.vz), along = p.vx * f.x + p.vz * f.z, side = p.vx * -f.z + p.vz * f.x;
    r.rotation.set(p.state === 'fall' ? (this.lean = (this.lean || 0) + (1.25 - (this.lean || 0)) * dt * 3) : (this.lean = (this.lean || 0) * Math.max(0, 1 - dt * 6)), this.yaw, 0);

    if (air) this.play('Idle_Neutral');
    else if (this.swingT > 0) this.swingT -= dt;
    else if (speed < 0.6) this.play(gun ? 'Idle_Gun' : 'Idle_Neutral');
    else { const n = Math.abs(side) > Math.abs(along) * 1.2 ? (side > 0 ? 'Run_Right' : 'Run_Left') : along < -0.5 ? 'Run_Back' : speed < 2.2 ? 'Walk' : 'Run', a = this.play(n); a.timeScale = n === 'Walk' ? speed / 1.6 : Math.max(0.55, speed / 5.4); }
    // the mixer skips values that did not change, so undo last frame's limb bending first
    if (this.saved) for (const [o, q, v] of this.saved) { o.quaternion.copy(q); o.position.copy(v); }
    this.mixer.update(dt);
    this.saved ||= Object.values(b).filter(o => /Body|Arm|Leg|[23][LR]$/.test(o.name)).map(o => [o, new THREE.Quaternion(), V()]);
    for (const [o, q, v] of this.saved) { q.copy(o.quaternion); v.copy(o.position); }

    this.crouch += ((p.crouch ? 1 : 0) - this.crouch) * Math.min(1, dt * 10); r.updateMatrixWorld(true);
    if (this.crouch > 0.02 && !air) { // no crouch clip in the model: lower the body and bend the knees to the feet
      const feet = ['L', 'R'].map(s => V().setFromMatrixPosition(b['Foot' + s].matrixWorld)), ankles = ['L', 'R'].map(s => { const u = b['LowerLeg' + s], q = V().setFromMatrixPosition(u.matrixWorld), k = V().setFromMatrixPosition(b['UpperLeg' + s].matrixWorld); const f0 = feet[s === 'L' ? 0 : 1]; return { u, q, k, f0 }; });
      const local = b.Body.parent.worldToLocal(V().setFromMatrixPosition(b.Body.matrixWorld).add(T1.set(0, -0.46 * this.crouch, 0))); b.Body.position.copy(local); b.Body.updateMatrixWorld(true); const pole = T3.set(f.x, 0.15, f.z).clone();
      ankles.forEach((o, i) => { const s = i ? 'R' : 'L', end = o.f0.clone(); end.y -= 0.46 * this.crouch; reach(b['UpperLeg' + s], b['LowerLeg' + s], end, o.f0, pole); });
    }
    if (air) this.sky(p, pos, f); else if (this.chute) this.chute.visible = false;
    if (gun) this.holdGun(p, gun, dt, time, f);
  }

  holdGun(p, gun, dt, time, f) {
    const b = this.bones, ready = p.ads || time - p.lastShot < 1.6 || p.crouch || (this.mode === 'show' ? false : Math.hypot(p.vx, p.vz) < 0.6), busy = p.reloadT > 0 || p.healT > 0; this.aim += ((ready && !busy ? 1 : 0) - this.aim) * Math.min(1, dt * 12); this.kick = Math.max(0, this.kick - dt * 9);
    const chest = T1.setFromMatrixPosition(b.Chest.matrixWorld).clone(), right = V().set(-f.z, 0, f.x), a = this.aim, dir = forward(p.yaw, p.pitch), look = V().set(dir.x, dir.y, dir.z);
    const rest = V().copy(f).multiplyScalar(0.62).addScaledVector(right, -0.72).add(T2.set(0, busy ? 0.1 : -0.42, 0)).normalize(); look.lerp(rest, 1 - a).normalize();
    const x = V().crossVectors(look, T2.set(0, 1, 0)).normalize(), y = V().crossVectors(x, look), z = look.clone().negate(); M1.makeBasis(x, y, z); gun.quaternion.setFromRotationMatrix(M1);
    gun.position.copy(chest).addScaledVector(right, 0.13 + (1 - a) * 0.05).addScaledVector(look, 0.27 * a + 0.13 - this.kick * 0.06).add(T2.set(0, 0.075 * a - (1 - a) * 0.17, 0)); gun.updateMatrixWorld(true);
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
