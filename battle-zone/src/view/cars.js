import * as THREE from 'three';
import { box, cyl, put, merge, tint } from './geo.js';
import { SEATS } from '../sim/cars.js';

const STEEL = 0x2a2c2e, BLACK = 0x101112, CHROME = 0x9a9d9c, SEAT = 0x3b2f24, W = 0.4; // W: wheel radius
export const WHEELS = [[-0.76, -1.24], [0.76, -1.24], [-0.76, 1.2], [0.76, 1.2]];
export const PAINTS = [0x4d5a34, 0x8c2f1c, 0xb59a63]; // field green, brick red, sand
/** a flat shape drawn in (z, y), made `t` thick across the jeep and centred on x */
function slab(x, t, points, holes = [], bevel = 0.018, color = 0xffffff) {
  const s = new THREE.Shape(); points.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y))); for (const [z, y, r] of holes) { const h = new THREE.Path(); h.absarc(-z, y, r, 0, Math.PI * 2, true); s.holes.push(h); }
  const d = Math.max(0.004, t - bevel * 2), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 }); g.translate(0, 0, -d / 2); g.rotateY(Math.PI / 2); g.translate(x, 0, 0); return tint(g, color);
}
/** points of the round cut above a wheel, front to back or back to front */
const arch = (z, r, from, to) => { const o = []; for (let i = 0; i <= 14; i++) { const a = from + ((to - from) * i) / 14; o.push([z - Math.cos(a) * r, W + Math.sin(a) * r]); } return o; };
const tube = (pts, r, c, seg = 24) => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.12), seg, r, 8), c);
const round = (w, h, d, r, c) => { const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, 1.571); s.absarc(-a, b, r, 1.571, 3.142); s.absarc(-a, -b, r, 3.142, 4.713); s.absarc(a, -b, r, 4.713, 6.284); const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -(d - 0.04) / 2); return tint(g, c); };

function painted() {
  const F = [-1.24, 0.52], B = [1.2, 0.52], parts = [];
  // engine box with a slightly falling bonnet, cut open above the front wheels
  parts.push(slab(0, 1.12, [[-1.8, 0.5], [-1.83, 0.93], [-1.76, 0.99], [-0.5, 1.07], [-0.5, 0.5]], [], 0.035));
  for (const q of [-1, 1]) {
    parts.push(slab(q * 0.75, 0.05, [[-0.52, 0.42], [-0.52, 1.05], [-0.42, 1.05], [-0.36, 0.74], [-0.28, 0.68], [0.34, 0.68], [0.44, 0.74], [0.52, 1.02], [1.86, 1.02], [1.88, 0.5], ...arch(B[0], B[1], Math.PI * 0.97, 0.03 * Math.PI), [0.6, 0.42]])); // side with a low door cut
    // front wing: a bent plate over the wheel
    const w = [...arch(F[0], F[1] + 0.03, 0.12 * Math.PI, 0.9 * Math.PI)], up = [...arch(F[0], F[1] + 0.075, 0.12 * Math.PI, 0.9 * Math.PI)].reverse(); parts.push(slab(q * 0.75, 0.4, [...w, [-0.52, 0.44], [-0.48, 0.5], ...up], [], 0.012));
    parts.push(slab(q * 0.8, 0.14, [...arch(B[0], B[1] - 0.01, 0.02 * Math.PI, 0.98 * Math.PI), ...arch(B[0], B[1] + 0.045, 0.02 * Math.PI, 0.98 * Math.PI).reverse()], [], 0.012)); // rear flare
    parts.push(put(box(0.03, 0.03, 0.5, 1), q * 0.3, 1.045, -1.15, -0.063));
  }
  parts.push(put(box(1.5, 0.03, 2.4, 1), 0, 0.46, 0.68), put(round(1.5, 0.5, 0.06, 0.05, 0xffffff), 0, 0.76, 1.87), put(round(1.5, 0.3, 0.1, 0.05, 0xffffff), 0, 0.97, -0.5), put(box(1.12, 0.05, 0.06, 1), 0, 1.11, -0.56));
  // wheel boxes inside, windscreen frame leaning back
  for (const q of [-1, 1]) { parts.push(put(box(0.2, 0.32, 1.0, 1), q * 0.64, 0.74, 1.2)); parts.push(put(box(0.055, 0.56, 0.045, 1), q * 0.68, 1.36, -0.42, 0.24)); } parts.push(put(box(1.415, 0.055, 0.045, 1), 0, 1.625, -0.355, 0.24), put(box(1.415, 0.06, 0.05, 1), 0, 1.1, -0.484, 0.24), put(box(0.035, 0.5, 0.04, 1), 0, 1.36, -0.42, 0.24));
  return merge(parts);
}
function details() {
  const p = [];
  // grille: dark opening behind flat bars, lamps in rings
  p.push(put(round(0.72, 0.32, 0.05, 0.04, BLACK), 0, 0.75, -1.825)); for (let i = 0; i < 5; i++) p.push(put(box(0.68, 0.018, 0.03, 1, CHROME), 0, 0.64 + i * 0.056, -1.86));
  for (const q of [-1, 1]) {
    p.push(put(tint(new THREE.TorusGeometry(0.1, 0.018, 8, 24), CHROME), q * 0.46, 0.79, -1.868), put(cyl(0.095, 0.08, 0.05, 20, BLACK), q * 0.46, 0.79, -1.845, Math.PI / 2));
    p.push(put(cyl(0.006, 0.006, 0.2, 6, BLACK), q * 0.79, 1.17, -0.42, 0, 0, q * -0.9), put(round(0.17, 0.12, 0.045, 0.03, BLACK), q * 0.9, 1.24, -0.42)); // mirrors
    p.push(put(box(0.07, 0.16, 0.035, 1, BLACK), q * 0.66, 0.86, 1.915), put(box(0.16, 0.05, 1.05, 1, STEEL), q * 0.84, 0.36, -0.02), put(box(0.06, 0.12, 0.05, 1, STEEL), q * 0.76, 0.41, -0.35), put(box(0.06, 0.12, 0.05, 1, STEEL), q * 0.76, 0.41, 0.35), put(box(0.09, 0.02, 0.05, 1, STEEL), q * 0.6, 1.06, -0.9, 0, 0, q * -0.3));
    // front seats
    p.push(put(round(0.46, 0.13, 0.48, 0.05, SEAT), SEATS[0][0] * -q, 0.7, SEATS[0][1] + 0.02), put(round(0.46, 0.56, 0.12, 0.08, SEAT), SEATS[0][0] * -q, 1.0, SEATS[0][1] + 0.3, 0.16), put(box(0.36, 0.16, 0.36, 1, STEEL), SEATS[0][0] * -q, 0.56, SEATS[0][1])); for (const s of [-0.09, 0.09]) p.push(put(box(0.012, 0.42, 0.015, 1, 0x241b14), SEATS[0][0] * -q + s, 1.02, SEATS[0][1] + 0.225, 0.16));
    p.push(tube([[q * 0.66, 0.5, 0.62], [q * 0.66, 1.62, 0.66], [q * 0.6, 1.74, 0.67]], 0.032, BLACK), tube([[q * 0.62, 1.7, 0.67], [q * 0.66, 1.05, 1.75]], 0.026, BLACK, 4));
    p.push(put(box(0.14, 0.07, 0.3, 1, STEEL), q * 0.4, 0.42, -1.95), put(tint(new THREE.TorusGeometry(0.045, 0.014, 6, 14), 0xa8372a), q * 0.4, 0.38, -2.0, 0, Math.PI / 2)); // tow hooks
    p.push(put(box(0.05, 0.05, 0.5, 1, STEEL), q * 0.42, 0.33, -1.24, 0.1), put(box(0.05, 0.05, 0.5, 1, STEEL), q * 0.42, 0.33, 1.2));
  }
  p.push(tube([[-0.6, 1.74, 0.67], [0, 1.75, 0.67], [0.6, 1.74, 0.67]], 0.032, BLACK)); // roll bar
  p.push(put(round(1.24, 0.12, 0.42, 0.05, SEAT), 0, 0.7, SEATS[2][1] + 0.05), put(round(1.24, 0.46, 0.11, 0.07, SEAT), 0, 0.98, SEATS[2][1] + 0.36, 0.14), put(box(1.1, 0.18, 0.34, 1, STEEL), 0, 0.56, SEATS[2][1] + 0.04));
  p.push(put(round(1.56, 0.17, 0.11, 0.04, STEEL), 0, 0.5, -1.98), put(round(1.5, 0.13, 0.1, 0.04, STEEL), 0, 0.47, 1.97), tube([[-0.42, 0.55, -1.99], [-0.36, 0.98, -2.0], [0.36, 0.98, -2.0], [0.42, 0.55, -1.99]], 0.026, STEEL)); // bumpers and bull bar
  p.push(put(cyl(0.05, 0.05, 1.5, 10, STEEL), 0, W, -1.24, 0, 0, Math.PI / 2), put(cyl(0.05, 0.05, 1.5, 10, STEEL), 0, W, 1.2, 0, 0, Math.PI / 2), put(tint(new THREE.SphereGeometry(0.13, 12, 8), STEEL), 0.05, W, 1.2), put(box(0.9, 0.16, 2.5, 1, BLACK), 0, 0.38, 0), put(cyl(0.035, 0.035, 0.5, 10, 0x6a5b4a), -0.45, 0.34, 1.78, Math.PI / 2));
  // dashboard
  p.push(put(round(1.38, 0.2, 0.12, 0.05, 0x1c1d1e), 0, 0.98, -0.4)); for (const [x, r] of [[-0.52, 0.05], [-0.4, 0.05], [-0.08, 0.035], [0.02, 0.035]]) p.push(put(cyl(r, r, 0.02, 18, 0xd9d6c8), x, 0.99, -0.335, Math.PI / 2)); p.push(put(cyl(0.02, 0.02, 0.34, 8, BLACK), -0.42, 0.97, -0.24, 1.15), put(cyl(0.01, 0.012, 0.26, 8, CHROME), -0.05, 0.62, -0.05, 0.25), put(tint(new THREE.SphereGeometry(0.026, 10, 8), BLACK), -0.05, 0.75, -0.02));
  // jerrycan, shovel, number plate, spare wheel carrier
  p.push(put(round(0.36, 0.44, 0.15, 0.05, 0x55603a), -0.5, 0.78, 2.0), put(box(0.12, 0.04, 0.04, 1, 0x3d462a), -0.5, 1.03, 2.0), put(cyl(0.014, 0.014, 0.95, 8, 0x8a5a2c), 0.785, 0.93, 1.1, Math.PI / 2), put(box(0.02, 0.2, 0.24, 1, 0x4a4c4c), 0.79, 0.92, 0.55), put(box(0.36, 0.11, 0.012, 1, 0xe7e4d6), 0, 0.5, -2.045));
  return merge(p);
}
function wheel() {
  const tyre = new THREE.LatheGeometry([[0.2, -0.1], [0.27, -0.125], [0.35, -0.125], [0.385, -0.1], [0.39, -0.03], [0.39, 0.03], [0.385, 0.1], [0.35, 0.125], [0.27, 0.125], [0.2, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 28), p = [tint(tyre.rotateZ(Math.PI / 2), 0x1b1a19)];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; for (const q of [-1, 1]) { const g = box(0.1, 0.03, 0.062, 1, 0x211f1d); put(g, q * 0.062, 0.392, 0, 0, q * 0.35, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationX(a + q * 0.065)); p.push(g); } }
  p.push(tint(new THREE.LatheGeometry([[0.0, 0.05], [0.07, 0.055], [0.1, 0.02], [0.17, 0.005], [0.205, 0.06], [0.215, 0.1], [0.2, 0.1], [0.19, -0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateZ(-Math.PI / 2), 0xb8b3a4), tint(new THREE.LatheGeometry([[0.0, 0.05], [0.07, 0.055], [0.1, 0.02], [0.17, 0.005], [0.205, 0.06], [0.215, 0.1], [0.2, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateZ(Math.PI / 2), 0xb8b3a4));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; for (const q of [-1, 1]) p.push(put(cyl(0.022, 0.022, 0.012, 8, BLACK), q * 0.014, Math.cos(a) * 0.135, Math.sin(a) * 0.135, 0, 0, Math.PI / 2)); } for (const q of [-1, 1]) p.push(put(cyl(0.035, 0.04, 0.05, 10, STEEL), q * 0.07, 0, 0, 0, 0, Math.PI / 2));
  return merge(p);
}
/** mud thrown up from below, dust on top and a little wear: a clean car would look like a toy */
function dirty(o, amount = 1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }); m.customProgramCacheKey = () => 'dirty' + amount;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vU = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL, vU; float dirt; float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i+e.yxx), f.x), mix(h3(i+e.xyx), h3(i+e.yyx), f.x), f.y), mix(mix(h3(i+e.xxy), h3(i+e.yxy), f.x), mix(h3(i+e.xyy), h3(i+e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float a = n3(vL * 3.1) * .6 + n3(vL * 9.) * .28 + n3(vL * 31.) * .12; dirt = smoothstep(.2, .85, a + (.78 - vL.y) * 1.1) * .85 + max(vU.y, 0.) * smoothstep(.42, .75, a) * .4; dirt = clamp(dirt, 0., 1.) * ${amount.toFixed(2)}; float chip = smoothstep(.74, .8, n3(vL * 23.)) * smoothstep(.5, .7, n3(vL * 5. + 7.)); diffuseColor.rgb = mix(diffuseColor.rgb * (.86 + a * .3), vec3(.05, .045, .04), chip * .45); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.235, .165, .10) * (.75 + a * .5), dirt); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, dirt);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - dirt;');
  }; return m;
}

let kit; // shared by every jeep
const parts = () => (kit ||= { body: painted(), bits: details(), wheel: wheel(), ring: merge([tint(new THREE.TorusGeometry(0.185, 0.016, 8, 28), BLACK), put(box(0.35, 0.03, 0.012, 1, BLACK), 0, 0, 0), put(box(0.03, 0.18, 0.012, 1, BLACK), 0, -0.09, 0), put(cyl(0.045, 0.045, 0.03, 14, BLACK), 0, 0, 0, Math.PI / 2)]), paint: PAINTS.map(c => dirty({ color: c, roughness: 0.42, metalness: 0.15 })), bit: dirty({ roughness: 0.62, metalness: 0.25 }, 0.6), rubber: dirty({ roughness: 0.9 }, 0.35), burnt: new THREE.MeshStandardMaterial({ color: 0x1c1814, roughness: 1, metalness: 0.1, side: THREE.DoubleSide }), glass: new THREE.MeshStandardMaterial({ color: 0x9fb4b0, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cf, emissiveIntensity: 0.55, roughness: 0.15 }), tail: new THREE.MeshStandardMaterial({ color: 0x7a0d08, emissive: 0xff2010, emissiveIntensity: 0.25, roughness: 0.3 }), stop: new THREE.MeshStandardMaterial({ color: 0xa0140c, emissive: 0xff2010, emissiveIntensity: 2.2, roughness: 0.3 }) });
function makeJeep(colour) {
  const k = parts(), g = new THREE.Group(), mesh = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; }; g.rotation.order = 'YXZ';
  mesh(k.body, k.paint[colour]); mesh(k.bits, k.bit); const glass = mesh(new THREE.PlaneGeometry(1.32, 0.5), k.glass, 0, 1.36, -0.42, false); glass.rotation.x = 0.24; const lamps = new THREE.CircleGeometry(0.088, 20).rotateY(Math.PI); for (const q of [-1, 1]) mesh(lamps, k.lamp, q * 0.46, 0.79, -1.876, false); const tail = [-1, 1].map(q => mesh(new THREE.BoxGeometry(0.05, 0.12, 0.012), k.tail, q * 0.66, 0.86, 1.936, false));
  const wheels = WHEELS.map(([x, z]) => { const a = new THREE.Group(), m = new THREE.Mesh(k.wheel, k.rubber); m.castShadow = true; a.position.set(x, W, z); a.add(m); g.add(a); return { a, m }; }); const spare = mesh(k.wheel, k.rubber, 0.28, 0.86, 2.02); spare.rotation.y = Math.PI / 2;
  const hold = new THREE.Group(); hold.position.set(SEATS[0][0], 1.05, -0.12); hold.rotation.x = -0.42; const ring = new THREE.Mesh(k.ring, k.bit); hold.add(ring); g.add(hold); g.userData = { wheels, ring, tail, glass, spin: 0 }; return g;
}

export class Cars {
  constructor(scene) { this.scene = scene; this.list = new Map(); }
  /** `pose`: where a jeep is on screen, between two steps of the rules */
  sync(m, pose, dt, fx) {
    for (const c of m.cars) {
      let g = this.list.get(c.id); if (!g) { g = makeJeep(c.paint); this.scene.add(g); this.list.set(c.id, g); } const q = pose(c), u = g.userData; g.position.set(q.x, q.y, q.z); g.rotation.set(c.pitch, q.yaw, c.roll); g.updateMatrixWorld(true);
      u.spin -= (c.v / W) * dt; u.wheels.forEach((w, i) => { w.m.rotation.x = u.spin; if (i < 2) w.a.rotation.y += (-c.turn - w.a.rotation.y) * Math.min(1, dt * 14); }); u.ring.rotation.z = -c.turn * 3.4;
      const stop = !c.dead && !!c.inp && (c.inp.brake || c.inp.mz * c.v < -0.5) ? kit.stop : kit.tail; for (const l of u.tail) l.material = stop;
      if (c.dead && !u.burnt) { u.burnt = true; u.glass.visible = false; g.traverse(o => { if (o.isMesh) o.material = kit.burnt; }); } u.t = (u.t || 0) + dt; if (u.t < 0.07) continue; u.t = 0;
      const at = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z)); if (Math.abs(c.v) > 4) for (const x of [-0.75, 0.75]) { const p = at(x, 0.12, 1.5); fx.puff(p.x, p.y, p.z, 1, [0.5, 0.41, 0.29, 0.3], { spread: 0.5, up: 0.5, size: 0.3 + Math.abs(c.v) * 0.03, life: 0.9, grav: -0.2 }); }
      if (c.dead || c.hp < 360) { const p = at(0, 1.0, -1.1); fx.puff(p.x, p.y, p.z, 1, c.dead ? [0.05, 0.045, 0.04, 0.6] : [0.3, 0.3, 0.3, 0.45], { spread: 0.25, up: 1.1, size: 0.55, life: 1.6, grav: -1.3 }); if (c.dead) fx.puff(p.x, p.y - 0.1, p.z, 1, [1, 0.42, 0.08, 0.9], { spread: 0.45, up: 0.9, size: 0.28, life: 0.45, grav: -1 }); }
    }
  }
  get(id) { return this.list.get(id); }
  clear() { for (const g of this.list.values()) this.scene.remove(g); this.list.clear(); }
}
