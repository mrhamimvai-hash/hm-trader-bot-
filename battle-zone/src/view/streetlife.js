import * as THREE from 'three'; import { makeStreet, moveStreet, drive, rideAlong, bench, contact } from './street.js'; import { Walker } from './walker.js'; import { LOOKS } from './looks.js';
/** The rickshaws, autos and people of the district (src/sim/traffic.js, src/sim/folk.js) on the screen. Who has gone out of sight waits in a pool for the next one of his kind. */
const NEAR = 9, MID = 28, RIDERS = 95, SHADOW = 34, P = new THREE.Vector3(), DARK = 0.7;
export class StreetLife {
  /** kit: { kinds: { kind: [shape, material] }, people: { who: { mesh, rig, material } } }; env: the sky that shines on varnish and glass */
  constructor(scene, kit, env = null) { this.scene = scene; this.kit = kit; this.cars = new Map(); this.folk = new Map(); this.pool = {}; this.n = 0; this.glass = new THREE.MeshStandardMaterial({ color: 0xcfe0e4, transparent: true, opacity: 0.16, roughness: 0.04, side: THREE.DoubleSide, depthWrite: false, envMap: env, envMapIntensity: 1.4 }); for (const [, m] of Object.values(kit.kinds)) m.envMap = env; }
  take(k, make) { return this.pool[k]?.pop() || make(); }
  give(k, o) { (this.pool[k] ||= []).push(o); }
  person(who) { return this.take(who, () => new Walker(this.kit.people[who], LOOKS[who])); }
  clear() { for (const id of [...this.cars.keys()]) this.dropCar(id); for (const id of [...this.folk.keys()]) this.dropMan(id); }
  dropCar(id) { const o = this.cars.get(id); this.cars.delete(id); this.scene.remove(o.g); o.who.forEach((n, i) => { o.g.remove(o.crew[i].root); this.give(n, o.crew[i]); }); this.give(o.kind, o.g); }
  dropMan(id) { const o = this.folk.get(id); this.folk.delete(id); this.scene.remove(o.g); o.g.remove(o.w.root); this.give(o.who, o.w); this.give('stand', o); }
  level(w, d) { w.detail(d < NEAR ? 0 : d < MID ? 1 : 2); w.mesh.castShadow = d < SHADOW; }
  /** `pose`, `stand`: where a vehicle or a person is between two steps of the rules; eye: the camera, look: where it looks, seen from above */
  sync(m, pose, stand, dt, eye, look = null) {
    this.n++; const away = q => Math.hypot(q.x - eye.x, q.z - eye.z), seen = (q, d) => !look || d < 9 || (q.x - eye.x) * look.x + (q.z - eye.z) * look.z > d * 0.2, now = new Set(); // what is behind the camera casts no shadow that one could miss
    for (const c of m.cars) {
      if (!c.crew || !this.kit.kinds[c.kind]) continue; now.add(c.id); let o = this.cars.get(c.id); if (!o) { const g = this.take(c.kind, () => makeStreet(...this.kit.kinds[c.kind], this.glass)); o = { g, kind: c.kind, who: c.crew, crew: c.crew.map(n => this.person(n)), t: 0, way: 0, k: c.id % 4 }; for (const w of o.crew) { g.add(w.root); w.t = c.id * 1.7 + w.t; } this.cars.set(c.id, o); this.scene.add(g); o.new = true; }
      const q = pose(c), d = away(q), g = o.g; g.position.set(q.x, q.y + 0.03, q.z); g.rotation.set(c.pitch, q.yaw, c.roll); moveStreet(g, c.v * dt, -c.turn, d); o.t += dt; const on = d < RIDERS && seen(q, d), every = d < MID ? 1 : d < 50 ? 2 : 4; for (const w of o.crew) w.root.visible = on; for (const l of g.userData.lods) l.castShadow = d < SHADOW * 1.6; if (!on || (!o.new && (this.n + o.k) % every)) continue; o.new = false;
      g.updateMatrixWorld(true); o.crew.forEach((w, i) => { this.level(w, d); const s = c.id + i * 2.1; if (i) rideAlong(w, g, i - 1, o.t, 0.4 * Math.sin(s + w.t * 0.4)); else drive(w, g, o.t, 0.15 * Math.sin(s + w.t * 0.5)); }); o.t = 0;
    }
    for (const id of [...this.cars.keys()]) if (!now.has(id)) this.dropCar(id); now.clear();
    for (const p of m.folk) {
      now.add(p.id); let o = this.folk.get(p.id); if (!o) { o = this.take('stand', () => { const g = new THREE.Group(), dark = [contact(0.34, 0.42, DARK), contact(0.34, 0.42, DARK)]; g.add(...dark); return { g, dark }; }); Object.assign(o, { w: this.person(p.who), who: p.who, t: 0, k: p.id % 3, new: true }); o.g.scale.setScalar(p.size); o.g.add(o.w.root); this.folk.set(p.id, o); this.scene.add(o.g); }
      const q = stand(p), d = away(q), g = o.g, w = o.w; g.position.set(q.x, q.y, q.z); g.visible = seen(q, d); o.t += dt; g.rotation.y = p.seat ? q.yaw : 0; if (!p.seat) { w.root.rotation.set(0, q.yaw + Math.PI, 0); w.root.position.set(0, 0, 0); } if (!g.visible || (!o.new && d > MID && (this.n + o.k) % (d < 60 ? 2 : 3))) continue; o.new = false; this.level(w, d); g.updateMatrixWorld(true); if (p.seat) bench(w, g, o.t, 0.35 * Math.sin(w.t * 0.31 + p.id)); else w.walk(0, 0, 0, q.yaw, p.v / p.size, o.t); o.t = 0;
      o.dark.forEach((c, i) => { c.visible = d < MID; if (!c.visible) return; g.worldToLocal(P.setFromMatrixPosition(w.bones[i ? 'FootR' : 'FootL'].matrixWorld)); c.position.set(P.x - Math.sin(q.yaw) * 0.05, 0.012, P.z - Math.cos(q.yaw) * 0.05); c.rotation.y = q.yaw; c.material.opacity = DARK * Math.max(0, 1 - Math.max(0, P.y - 0.09) / 0.1); });
    }
    for (const id of [...this.folk.keys()]) if (!now.has(id)) this.dropMan(id);
  }
}
