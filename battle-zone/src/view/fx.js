import * as THREE from 'three';
import { ZONES, WEAPONS } from '../sim/config.js';
import { DROP } from '../sim/drops.js';
import { box, cyl, put, merge, tint } from './geo.js';
import { gunGeo, gunMaterial } from './guns.js';

const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...o });
const V = () => new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);

/** a soft ring: clear at both edges */
const RING = (() => { const g = new THREE.RingGeometry(0.72, 1, 40, 2).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const e = Math.abs(Math.hypot(p.getX(i), p.getZ(i)) - 0.86) < 0.05 ? 1 : 0; c.set([1, 1, 1, e], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g; })();
export class Effects {
  constructor(scene, tex) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    // bullet trails
    this.trails = Array.from({ length: 48 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.visible = false; scene.add(m); return { m, life: 0 }; }); this.ti = 0;
    // dust and sparks
    const N = 420; this.p = Array.from({ length: N }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })); this.pi = 0; const g = new THREE.BufferGeometry(); this.pa = new Float32Array(N * 3); this.pc = new Float32Array(N * 4); this.ps = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pa, 3)); g.setAttribute('tone', new THREE.BufferAttribute(this.pc, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.ps, 1)); this.pu = { map: { value: glow }, h: { value: 500 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.pu, vertexShader: 'attribute vec4 tone; attribute float size; varying vec4 c; uniform float h; void main(){ c = tone; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = size * h / -p.z; }', fragmentShader: 'varying vec4 c; uniform sampler2D map; void main(){ gl_FragColor = c * vec4(1., 1., 1., texture2D(map, gl_PointCoord).a); if (gl_FragColor.a < .01) discard; }' })); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    // muzzle flashes
    this.flashes = Array.from({ length: 8 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc766, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.visible = false; scene.add(s); return { s, life: 0 }; }); this.fi = 0; this.light = new THREE.PointLight(0xffb45a, 0, 11, 2); scene.add(this.light);
    // zone wall
    this.zu = { time: { value: 0 } }; this.zone = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 130, 96, 1, true), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: this.zu, vertexShader: 'varying vec3 w; varying float y; void main(){ y = uv.y; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `varying vec3 w; varying float y; uniform float time; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float a = atan(w.z, w.x) * 26.; float k = n(vec2(a, w.y * .16 - time * .9)) * .6 + n(vec2(a * 2.2, w.y * .34 - time * 1.6)) * .4; float e = smoothstep(.45, .8, k), f = pow(1. - y, 1.6); gl_FragColor = vec4(mix(vec3(.02, .55, .32), vec3(.55, 1., .7), e), (.14 + e * .34) * f); }` })); this.zone.renderOrder = 4; this.zone.visible = false; scene.add(this.zone);
    // loot: one instanced mesh per kind
    const wood = std({ map: tex.planks }), geos = {
      med: [merge([box(0.42, 0.24, 0.3, 1, 0xe9ece6), put(box(0.2, 0.012, 0.065, 1, 0x1f9c48), 0, 0.125, 0), put(box(0.065, 0.012, 0.2, 1, 0x1f9c48), 0, 0.125, 0), put(box(0.12, 0.04, 0.03, 1, 0x444444), 0, 0.14, -0.14)]), std({})],
      ammo: [merge([box(0.36, 0.22, 0.22, 1, 0x4b5a34), put(box(0.37, 0.05, 0.23, 1, 0x39462a), 0, 0.1, 0), put(box(0.18, 0.08, 0.225, 1, 0xd9b84a), 0, -0.02, 0)]), std({ roughness: 0.5, metalness: 0.3 })],
      vest: [merge([put(box(0.44, 0.5, 0.12, 1, 0x26303a), 0, 0.12, 0, -1.2), put(box(0.13, 0.13, 0.05, 1, 0x3c4a58), -0.12, 0.2, 0.05, -1.2), put(box(0.13, 0.13, 0.05, 1, 0x3c4a58), 0.12, 0.2, 0.05, -1.2)]), std({})],
      wall: [merge([put(tint(new THREE.CapsuleGeometry(0.11, 0.26, 4, 10), 0xb79f6c), 0, 0, 0, 0, 0, 1.57), put(tint(new THREE.CapsuleGeometry(0.11, 0.26, 4, 10), 0xa88f5e), 0.03, 0.17, 0.02, 0, 0.3, 1.57)]), std({ roughness: 1 })],
      ...Object.fromEntries(Object.keys(WEAPONS).filter(k => k !== 'fist').map(k => [k, [gunGeo(k, 1), gunMaterial(k)]])) };
    this.loot = {}; for (const k in geos) { const m = new THREE.InstancedMesh(...geos[k], 160); m.count = 0; m.castShadow = true; m.frustumCulled = false; scene.add(m); this.loot[k] = m; }
    this.ring = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }), 400); this.ring.count = 0; this.ring.frustumCulled = false; scene.add(this.ring); this.lootKey = '';
    // sandbag cover
    const bags = []; for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) { const g = tint(new THREE.CapsuleGeometry(0.125, 0.3, 4, 8), new THREE.Color(0xa89468).multiplyScalar(0.8 + ((i * 7 + j * 5) % 5) * 0.08)); put(g, -1.27 + i * 0.52 + (j % 2 ? 0.0 : -0.06), 0.1 + j * 0.215, 0, 0, 0, 1.57); bags.push(g); } for (const x of [-1.4, 1.4]) bags.push(put(cyl(0.05, 0.06, 2.3, 8, 0x8a7a42), x, 0.95, 0.17)); this.bagGeo = merge(bags); this.bagMat = std({ roughness: 1, map: tex.sand }); this.walls = new Map();
    this.plane = makePlane(); scene.add(this.plane); this.cargo = makePlane(); this.cargo.scale.setScalar(0.62); scene.add(this.cargo); this.crates = new Map();
    this.pin = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 90, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.pin.visible = false; scene.add(this.pin);
  }
  puff(x, y, z, n, col, { spread = 1.2, up = 1, size = 0.22, life = 0.6, grav = 3 } = {}) { for (let i = 0; i < n; i++) { const q = this.p[this.pi]; this.pi = (this.pi + 1) % this.p.length; Object.assign(q, { x, y, z, vx: (Math.random() - 0.5) * spread * 2, vy: Math.random() * up * 2, vz: (Math.random() - 0.5) * spread * 2, life: life * (0.6 + Math.random() * 0.6), max: life, col, size: size * (0.6 + Math.random() * 0.8), grav }); } }
  /** a ring that runs over the water (its surface is at 0) and fades */
  ripple(x, z, size) { this.rings ||= Array.from({ length: 24 }, () => { const o = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xdfeef2, transparent: true, depthWrite: false, vertexColors: true })); o.visible = false; o.renderOrder = 4; this.scene.add(o); return o; }); const o = this.rings[(this.ri = ((this.ri || 0) + 1) % 24)]; o.visible = true; o.position.set(x, 0.07, z); o.userData = { t: 0, size }; }
  shot(from, e, own) {
    const melee = e.w === 'fist'; if (!melee) { const f = this.flashes[this.fi++ % 8]; f.s.position.copy(from); f.s.scale.setScalar(own ? 0.45 : 0.8); f.life = 0.045; f.s.material.rotation = Math.random() * 6; this.light.position.copy(from); this.light.intensity = 26; }
    for (const p of e.ends) {
      if (!melee) { const t = this.trails[this.ti++ % 48], a = from, d = Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z); t.m.position.set((p.x + a.x) / 2, (p.y + a.y) / 2, (p.z + a.z) / 2); t.m.quaternion.setFromUnitVectors(up, V().set(p.x - a.x, p.y - a.y, p.z - a.z).normalize()); t.m.scale.set(0.022, 0.022, d); t.life = 0.07; }
      if (p.on === 'body') this.puff(p.x, p.y, p.z, 4, [0.5, 0.06, 0.04, 0.7], { spread: 0.7, size: 0.13, life: 0.35 });
      else if (p.on === 'ground') this.puff(p.x, p.y, p.z, e.ends.length > 1 ? 2 : 6, [0.46, 0.36, 0.25, 0.6], { up: 1.6, size: 0.24 });
      else if (p.on) { this.puff(p.x, p.y, p.z, e.ends.length > 1 ? 2 : 4, [0.6, 0.56, 0.5, 0.6], {}); this.puff(p.x, p.y, p.z, 2, [1, 0.75, 0.3, 1], { spread: 2.5, size: 0.05, life: 0.25, grav: 9 }); }
    }
  }
  boom(x, y, z) { this.light.position.set(x, y + 2, z); this.light.intensity = 900; this.puff(x, y + 1, z, 46, [1, 0.5, 0.12, 0.95], { spread: 5, up: 5, size: 1.1, life: 0.55, grav: 1 }); this.puff(x, y + 1.4, z, 40, [0.07, 0.06, 0.055, 0.8], { spread: 3, up: 4, size: 1.7, life: 2.2, grav: -0.6 }); this.puff(x, y + 0.6, z, 30, [1, 0.8, 0.4, 1], { spread: 9, up: 8, size: 0.09, life: 0.9, grav: 12 }); this.puff(x, y + 0.2, z, 24, [0.5, 0.4, 0.27, 0.6], { spread: 6, up: 1, size: 0.9, life: 1.3, grav: 0.3 }); }
  syncLoot(m) {
    const at = this.eye || (this.eye = { x: 0, z: 0 }), key = Math.round(at.x / 12) + ':' + Math.round(at.z / 12) + ':' + m.loot.length + ':' + (m.loot.at(-1)?.id ?? 0) + ':' + (m.loot[0]?.id ?? 0); if (key === this.lootKey) return; this.lootKey = key; const n = {}, d = new THREE.Object3D(), c = new THREE.Color(); let r = 0;
    for (const l of m.loot) { if (Math.hypot(l.x - at.x, l.z - at.z) > 130) continue; const g = this.loot[l.item], i = n[l.item] ||= 0; if (i >= 160 || r >= 400) continue; const gun = !!WEAPONS[l.item]; d.position.set(l.x, l.y + (gun ? 0.09 : 0.14) + (l.up || 0), l.z); d.rotation.set(0, l.id * 2.3, gun ? 1.5 : 0); d.scale.setScalar(gun ? 1.35 : 1); d.updateMatrix(); g.setMatrixAt(i, d.matrix); n[l.item]++; d.position.y = l.y + 0.05 + (l.up || 0); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); this.ring.setMatrixAt(r, d.matrix); this.ring.setColorAt(r++, c.set(l.item === 'm7' || l.left > 100 ? 0xff5a3c : WEAPONS[l.item]?.kind === 'dm' ? 0xc77dff : gun ? 0xffb52e : l.item === 'med' ? 0x4dff88 : l.item === 'vest' ? 0x5ab8ff : 0xd8d8c8)); }
    for (const k in this.loot) { this.loot[k].count = n[k] || 0; this.loot[k].instanceMatrix.needsUpdate = true; } this.ring.count = r; this.ring.instanceMatrix.needsUpdate = true; if (this.ring.instanceColor) this.ring.instanceColor.needsUpdate = true;
  }
  update(m, dt, time, cam) {
    for (const o of this.rings || []) if (o.visible) { const u = (o.userData.t += dt / 1.5); o.visible = u < 1; o.scale.setScalar(o.userData.size * (0.25 + 0.75 * Math.sqrt(u))); o.material.opacity = 0.5 * (1 - u) ** 1.3; }
    for (const t of this.trails) { t.life -= dt; t.m.visible = t.life > 0; if (t.life > 0) t.m.material.opacity = (t.life / 0.07) * 0.75; }
    for (const f of this.flashes) { f.life -= dt; f.s.visible = f.life > 0; } this.light.intensity *= Math.exp(-dt * 40);
    this.p.forEach((q, i) => { if (q.life <= 0) { this.ps[i] = 0; return; } q.life -= dt; q.vy -= q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const k = Math.max(0, q.life / q.max); this.pa.set([q.x, q.y, q.z], i * 3); this.pc.set([q.col[0], q.col[1], q.col[2], q.col[3] * Math.min(1, k * 1.5)], i * 4); this.ps[i] = q.size * (1.6 - k * 0.6) * 1.6; }); for (const k of ['position', 'tone', 'size']) this.points.geometry.attributes[k].needsUpdate = true;
    if (!m) return; this.zu.time.value = time; this.zone.visible = !!m.zone; if (m.zone) { this.zone.position.set(m.zone.x, 55, m.zone.z); this.zone.scale.set(m.zone.r, 1, m.zone.r); }
    this.syncLoot(m);
    const live = new Set(m.walls); for (const [w, g] of this.walls) if (!live.has(w)) { this.scene.remove(g); this.walls.delete(w); this.puff(w.obs.x, w.obs.y0 + 1.8, w.obs.z, 26, [0.66, 0.56, 0.38, 0.8], { spread: 2, up: 1.5, size: 0.5, life: 0.9 }); }
    for (const w of m.walls) { let g = this.walls.get(w); if (!g) { g = new THREE.Mesh(this.bagGeo, this.bagMat); g.castShadow = g.receiveShadow = true; g.position.set(w.obs.x, w.obs.y0 + 1, w.obs.z); g.rotation.y = w.obs.rot; g.userData.t = 0; this.scene.add(g); this.walls.set(w, g); this.puff(w.obs.x, w.obs.y0 + 1.1, w.obs.z, 16, [0.6, 0.5, 0.34, 0.7], { spread: 1.8, size: 0.4 }); } g.userData.t = Math.min(1, g.userData.t + dt * 7); g.scale.y = 0.15 + 0.85 * g.userData.t; }
    this.plane.visible = !!m.plane && m.plane.s < 255; if (this.plane.visible) { this.plane.position.set(m.plane.x, m.plane.y + 1.5, m.plane.z); this.plane.rotation.y = m.plane.yaw; for (const p of this.plane.userData.props) p.rotation.z += dt * 40; }
    this.drops(m, dt, time);
  }
  /** airdrops: the plane that brings them, the crate under its parachute, then red smoke and a light until it is opened */
  drops(m, dt, time) {
    const c = m.drops.find(d => d.s < 330); this.cargo.visible = !!c; if (c) { this.cargo.position.set(c.x + c.dx * c.s, m.world.height(c.x, c.z) + 80, c.z + c.dz * c.s); this.cargo.rotation.y = Math.atan2(-c.dx, -c.dz); for (const p of this.cargo.userData.props) p.rotation.z += dt * 45; }
    for (const d of m.drops) {
      if (d.away) continue; let g = this.crates.get(d); if (!g) { g = makeCrate(); this.scene.add(g); this.crates.set(d, g); } const u = g.userData, sway = d.landed ? 0 : Math.sin(time * 1.7 + d.id) * 0.09;
      g.position.set(d.x, d.y, d.z); g.rotation.set(sway * 0.7, d.yaw, sway); u.fall = d.landed ? u.fall + dt : 0; u.chute.visible = u.fall < 1.6; u.chute.scale.set(1 + u.fall * 0.4, Math.max(0.05, 1 - u.fall * 0.65), 1 + u.fall * 0.4); u.chute.position.set(u.fall * 1.5, 0, u.fall * 0.8);
      u.open += ((d.opened ? 1 : 0) - u.open) * Math.min(1, dt * 6); u.lid.rotation.x = -u.open * 1.9; u.beam.visible = !d.opened; u.beam.material.opacity = 0.2 + Math.sin(time * 3) * 0.06; if (d.landed && !d.opened && (u.smoke = (u.smoke || 0) - dt) <= 0) { u.smoke = 0.09; this.puff(d.x + 0.5, d.y + DROP.h, d.z, 1, [0.75, 0.09, 0.06, 0.38], { spread: 0.3, up: 1.4, size: 0.6, life: 2.4, grav: -1.1 }); }
    }
  }
  mark(p) { this.pin.visible = !!p; if (p) this.pin.position.set(p.x, p.y + 44, p.z); }
  reset() { for (const o of this.rings || []) o.visible = false; for (const g of this.walls.values()) this.scene.remove(g); this.walls.clear(); this.lootKey = ''; for (const q of this.p) q.life = 0; this.zone.visible = false; this.plane.visible = this.cargo.visible = false; for (const g of this.crates.values()) this.scene.remove(g); this.crates.clear(); this.mark(null); for (const k in this.loot) this.loot[k].count = 0; this.ring.count = 0; }
}

function makePlane() {
  const c = 0x55604a, d = 0x3c4536, k = 0x20241e, g = new THREE.Group(), parts = [], body = new THREE.CapsuleGeometry(1.9, 13, 8, 20); parts.push(put(tint(body, c), 0, 0, 0, Math.PI / 2));
  parts.push(put(box(27, 0.3, 3, 4, c), 0, 1.7, -1), put(box(9.5, 0.22, 1.8, 4, c), 0, 0.9, 8.2), put(box(0.24, 4.2, 2.4, 4, d), 0, 2.8, 8.2), put(box(2.2, 0.7, 1.4, 4, 0x182226), 0, 0.95, -7.6, 0.5)); const props = [];
  for (const x of [-8.5, -4.5, 4.5, 8.5]) { parts.push(put(cyl(0.5, 0.6, 2.7, 12, d), x, 1.35, -2.1, Math.PI / 2)); const p = new THREE.Mesh(merge([box(0.18, 3.5, 0.06, 1, k), box(3.5, 0.18, 0.06, 1, k)]), std({})); p.position.set(x, 1.35, -3.6); g.add(p); props.push(p); }
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.5, metalness: 0.3 }))); g.userData.props = props; g.visible = false; return g;
}
const crateParts = {};
function makeCrate() {
  const S = DROP.r * 2, H = DROP.h, o = 0x5b6a3d, e = 0x2c3324, y = 0xd9a520, K = crateParts; if (!K.box) {
    const rim = []; for (const x of [-1, 1]) for (const z of [-1, 1]) rim.push(put(box(0.09, H - 0.16, 0.09, 1, e), x * (S / 2 - 0.02), (H - 0.16) / 2, z * (S / 2 - 0.02))); for (const q of [0.05, H - 0.2]) for (const d of [-1, 1]) rim.push(put(box(S + 0.04, 0.09, 0.08, 1, e), 0, q, d * S / 2), put(box(0.08, 0.09, S + 0.04, 1, e), d * S / 2, q, 0));
    for (const d of [-1, 1]) rim.push(put(box(S * 0.62, 0.16, 0.012, 1, y), 0, H * 0.5, d * (S / 2 + 0.004)), put(box(0.012, 0.16, S * 0.62, 1, y), d * (S / 2 + 0.004), H * 0.5, 0), put(box(0.05, H - 0.1, 0.02, 1, 0x1c1f1a), d * 0.4, (H - 0.1) / 2, S / 2 + 0.03), put(box(0.05, H - 0.1, 0.02, 1, 0x1c1f1a), d * 0.4, (H - 0.1) / 2, -S / 2 - 0.03));
    K.box = merge([put(box(S, 0.08, S, 1, o), 0, 0.05, 0), ...[-1, 1].flatMap(d => [put(box(S, H - 0.16, 0.05, 1, o), 0, (H - 0.16) / 2, d * (S / 2 - 0.025)), put(box(0.05, H - 0.16, S, 1, o), d * (S / 2 - 0.025), (H - 0.16) / 2, 0)]), ...rim]); K.lid = merge([put(box(S + 0.08, 0.12, S + 0.08, 1, o), 0, 0.06, S / 2), put(box(S + 0.1, 0.05, 0.1, 1, e), 0, 0.1, S / 2 - 0.35), put(box(S + 0.1, 0.05, 0.1, 1, e), 0, 0.1, S / 2 + 0.35)]); K.mat = std({ roughness: 0.65, metalness: 0.15 });
    const cap = new THREE.SphereGeometry(2.7, 24, 9, 0, Math.PI * 2, 0, Math.PI * 0.46), p = cap.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(Math.floor(cap.attributes.uv.getX(i) * 12 + 0.01) % 2 ? [0.62, 0.06, 0.04] : [0.78, 0.74, 0.66], i * 3); cap.setAttribute('color', new THREE.BufferAttribute(c, 3)); K.cap = cap; const l = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; l.push(Math.sign(Math.cos(a)) * 0.5, H, Math.sign(Math.sin(a)) * 0.5, Math.cos(a) * 2.68, 5.1, Math.sin(a) * 2.68); } K.ropes = new THREE.BufferGeometry(); K.ropes.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); K.capMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }); K.ropeMat = new THREE.LineBasicMaterial({ color: 0x1c1c1c }); K.beam = new THREE.CylinderGeometry(0.35, 0.35, 70, 8, 1, true); K.beamMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, fog: false }); }
  const g = new THREE.Group(), b = new THREE.Mesh(K.box, K.mat), lid = new THREE.Mesh(K.lid, K.mat), chute = new THREE.Group(), cap = new THREE.Mesh(K.cap, K.capMat), beam = new THREE.Mesh(K.beam, K.beamMat); b.castShadow = b.receiveShadow = lid.castShadow = cap.castShadow = true; lid.position.set(0, H - 0.14, -S / 2); cap.position.y = 4.75; chute.add(cap, new THREE.LineSegments(K.ropes, K.ropeMat)); beam.position.y = 36; beam.renderOrder = 4; g.add(b, lid, chute, beam); g.userData = { lid, chute, beam, open: 0, fall: 0 }; return g;
}
export { ZONES };
