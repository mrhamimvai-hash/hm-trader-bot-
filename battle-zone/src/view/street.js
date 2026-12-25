// Rickshaws and battery autos of the streets: shapes with colours from photographs, see samples/street/README.md
import * as THREE from 'three';

const TYPE = { u2: Uint16Array, i1: Int8Array, u1: Uint8Array };
/** kind.bin -> { count, wheels, ..., geo: { part: [near, far] }, glass: [near, far] } */
export function readStreet(buf) {
  const n = new DataView(buf).getUint32(4, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), a = {}; for (const [k, t, o, c] of d.arrays) a[k] = new TYPE[t](buf, 8 + n + o, c);
  const P = new Float32Array(d.count * 3); for (let i = 0; i < P.length; i++) P[i] = d.lo[i % 3] + (a.position[i] / 65535) * (d.hi[i % 3] - d.lo[i % 3]);
  const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(a.normal, 3, true), uv: new THREE.BufferAttribute(a.uv, 2, true), light: new THREE.BufferAttribute(a.light, 3, true) }; d.geo = {}; d.glass = [];
  for (const [name, lod, what, from, count] of d.parts) { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(a.index.slice(from, from + count), 1)); if (what === 'glass') d.glass[lod] = count ? g : null; else (d.geo[name] ||= [])[lod] = g; }
  return d;
}
/** photograph as colour; how rough, how metallic and how much daylight comes with the corners */
export function streetMaterial(map, env = null) {
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMap: env });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 light; varying vec3 vLt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLt = light;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLt;')
      .replace('#include <roughnessmap_fragment>', 'float lum = dot(diffuseColor.rgb, vec3(.3, .6, .1)); float roughnessFactor = clamp(vLt.x + (.12 - lum) * .22, .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLt.y;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vLt.z; reflectedLight.indirectSpecular *= smoothstep(.08, .8, vLt.z); reflectedLight.directSpecular *= smoothstep(0., .35, vLt.z);');
  }; m.customProgramCacheKey = () => 'street'; return m;
}
const FAR = 30; let soft = null;
/** the dark where a tyre or a sole meets the ground, which no shadow map catches */
export function contact(w, l, dark = 0.75) {
  if (!soft && globalThis.document) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [a, b] of [[0, 1], [0.35, 0.75], [0.7, 0.2], [1, 0]]) q.addColorStop(a, `rgba(0,0,0,${b})`); x.fillStyle = q; x.fillRect(0, 0, 64, 64); soft = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: 0, transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.y = 0.012; m.renderOrder = 1; return m;
}
/** one vehicle, standing on y = 0 with its front to -z; `u` holds what turns */
export function makeStreet(d, material, glass) {
  const g = new THREE.Group(), lods = []; g.rotation.order = 'YXZ'; const mesh = (part, to) => { const m = new THREE.Mesh(d.geo[part][0], material); m.castShadow = m.receiveShadow = true; m.userData.lod = d.geo[part]; lods.push(m); to.add(m); return m; }; mesh('body', g);
  if (glass && d.glass[0]) { const m = new THREE.Mesh(d.glass[0], glass); m.renderOrder = 2; g.add(m); }
  let bars = null; if (d.steer) { const [[x, y, z], [, dy, dz]] = d.steer; bars = new THREE.Group(); bars.position.set(x, y, z); bars.userData.axis = new THREE.Vector3(0, dy, -dz).normalize(); g.add(bars); if (d.geo.steer) mesh('steer', bars).position.set(-x, -y, -z); }
  const wheels = d.wheels.map(([part, x, y, z, front]) => { const roll = new THREE.Group(); roll.position.set(x, y, z); if (front && bars) { roll.position.sub(bars.position); bars.add(roll); } else g.add(roll); const m = mesh(part, roll); if (x < 0) m.rotation.y = Math.PI; return { roll, r: y }; });
  for (const [, x, y, z] of d.wheels) { const c = contact(0.3, y * 1.5); c.position.x = x; c.position.z = z; g.add(c); } { const c = contact(1.7, 2.6, 0.5); c.position.z = 0.5; g.add(c); }
  let crank = null; const pedals = []; if (d.crank) { crank = new THREE.Group(); crank.position.set(...d.crank); g.add(crank); mesh('crank', crank); for (const [x, y] of d.pedals) { const p = new THREE.Group(); p.position.set(x, y, 0); crank.add(p); mesh('pedal', p); pedals.push(p); } }
  g.userData = { d, wheels, bars, crank, pedals, lods, spin: 0, turn: 0, far: 0, bump: Math.random() * 9 }; return g;
}
/** `way`: metres driven since the last picture; `steer`: angle of the bars; `off`: how far the eye is */
export function moveStreet(g, way, steer, off = 0) {
  const u = g.userData; u.spin -= way; for (const w of u.wheels) w.roll.rotation.x = u.spin / w.r; if (u.bars) { u.turn += (steer - u.turn) * 0.2; u.bars.quaternion.setFromAxisAngle(u.bars.userData.axis, u.turn); }
  if (u.crank) { u.crank.rotation.x = u.spin / u.wheels[1].r / 2.1; for (const p of u.pedals) p.rotation.x = -u.crank.rotation.x; }
  const f = off > FAR + (u.far ? -4 : 0) ? 1 : 0; if (f !== u.far) { u.far = f; for (const m of u.lods) m.geometry = m.userData.lod[f]; }
}

const A = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
/** where the grips of the bars are now, seen from the vehicle: right one x > 0 */
function grip(g, q) { const u = g.userData, [x, y, z] = u.d.bars; return A.set(q * x, y, z).sub(u.bars.position).applyQuaternion(u.bars.quaternion).add(u.bars.position); }
/** who drives: a rickshaw is pedalled, an auto steered. dt is only for the breath */
export function drive(w, g, dt, look = 0) {
  const u = g.userData, d = u.d, [, sy, sz] = d.seat, hands = [-1, 1].map(q => { const p = grip(g, q); return [p.x, p.y + 0.045, p.z + 0.075]; }), palms = [0.05, -0.45, -1, -1, 0.1, 0.15];
  if (u.crank) { const a = u.crank.rotation.x, tilt = [], feet = u.pedals.map((p, i) => { A.copy(p.position).applyAxisAngle(X, a).add(u.crank.position); const down = (u.crank.position.y - A.y) / 0.19, t = (-0.16 - 0.26 * Math.max(0, down) - 0.05 * down); tilt[i] = t; return [A.x + Math.sign(A.x) * 0.012, A.y + 0.10 + 0.11 * Math.sin(-t), A.z + 0.105]; }); const L = feet[0][0] < 0 ? 0 : 1, sway = Math.sin(a) * 0.012; return w.sit(g, { seat: [sway, sy + 0.045, sz], feet: [feet[L], feet[1 - L]], tilt: [tilt[L], tilt[1 - L]], hands, palms, lean: 0.36, look, curl: 1.15, knees: 0.1, elbows: 0.55 }, dt); }
  return w.sit(g, { seat: [0, sy + 0.08, sz], feet: [[-0.17, d.floor + 0.085, sz - 0.42], [0.17, d.floor + 0.085, sz - 0.42]], hands, palms, lean: 0.1, look, curl: 1.15, knees: 0.45, elbows: 0.8 }, dt);
}
/** who is driven: place 0… of `d.places` */
/** somebody on a bench; g is his own group, which stands at his place and looks where he looks */
export const bench = (w, g, dt, look = 0) => w.sit(g, { seat: [0, 0.595, 0.02], feet: [[-0.12, 0.085, -0.46], [0.11, 0.085, -0.5]], hands: [[-0.11, 0.655, -0.3], [0.10, 0.655, -0.31]], palms: [0.2, -0.45, -1, -1, 0.1, 0.2], lean: 0.06, look, curl: 0.35, knees: 0.12, elbows: 0.35 }, dt);
export function rideAlong(w, g, place, dt, look = 0) {
  const [x, y, z, fy, fz] = g.userData.d.places[place]; w.sit(g, { seat: [x, y + 0.085, z], feet: [[x - 0.11, fy + 0.08, fz], [x + 0.1, fy + 0.08, fz + 0.03]], hands: [[x - 0.10, y + 0.115, z - 0.30], [x + 0.09, y + 0.115, z - 0.31]], palms: [0.2, -0.45, -1, -1, 0.1, 0.2], lean: -0.16, look, curl: 0.35, knees: 0.1, elbows: 0.35 }, dt);
}
