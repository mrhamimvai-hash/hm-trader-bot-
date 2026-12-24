// The vehicles: light copies of our own models and of the Khronos "Car Concept" (see tools/cars/README.md), one file for all of them.
import * as THREE from 'three';
import { KINDS } from '../sim/cars.js';

/** mud thrown up from below, dust on top and a little wear: a clean car would look like a toy */
function dirty(o, amount = 1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }); m.customProgramCacheKey = () => 'dirty' + amount;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vU = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL, vU; float dirt; float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i+e.yxx), f.x), mix(h3(i+e.xyx), h3(i+e.yyx), f.x), f.y), mix(mix(h3(i+e.xxy), h3(i+e.yxy), f.x), mix(h3(i+e.xyy), h3(i+e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float a = n3(vL * 3.1) * .6 + n3(vL * 9.) * .28 + n3(vL * 31.) * .12; dirt = smoothstep(.2, .85, a + (.78 - vL.y) * 1.1) * .85 + max(vU.y, 0.) * smoothstep(.42, .75, a) * .4; dirt = clamp(dirt, 0., 1.) * ${amount.toFixed(2)}; float chip = smoothstep(.74, .8, n3(vL * 23.)) * smoothstep(.5, .7, n3(vL * 5. + 7.)); diffuseColor.rgb = mix(diffuseColor.rgb * (.86 + a * .3), vec3(.05, .045, .04), chip * .45 * ${amount.toFixed(2)}); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.235, .165, .10) * (.75 + a * .5), dirt); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, dirt);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - dirt;');
  }; return m;
}

/** cars.bin -> { kind: { paint, wheels, steer, box, parts: { name: geometry } } } */
export function readCars(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let base = 4 + n; const pad = x => Math.ceil(x / 4) * 4;
  for (const k of Object.values(head)) for (const [name, p] of Object.entries(k.parts)) {
    const g = new THREE.BufferGeometry(); let at = base + p.at; const pos = new Float32Array(p.n * 3), raw = new Int16Array(buf.slice(at, at + p.n * 6)); for (let i = 0; i < pos.length; i++) pos[i] = (raw[i] / 32767) * p.scale; at += pad(p.n * 6);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, at, p.n * 3), 3, true)); at += pad(p.n * 3);
    const rgb = new Uint8Array(buf, at, p.n * 4), lin = new Float32Array(p.n * 3), c = new THREE.Color(); for (let i = 0; i < p.n; i++) { c.setRGB(rgb[i * 4] / 255, rgb[i * 4 + 1] / 255, rgb[i * 4 + 2] / 255, THREE.SRGBColorSpace); c.toArray(lin, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(lin, 3)); at += p.n * 4;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(at, at + p.i * 2)), 1)); p.groups.forEach(([cls, from, count], i) => g.addGroup(from, count, i)); g.computeBoundingSphere(); k.parts[name] = Object.assign(g, { classes: p.groups.map(q => q[0]) });
  } return head;
}
const STD = o => new THREE.MeshStandardMaterial(o), RED = { color: 0x7a0d08, emissive: 0xff2010, roughness: 0.3 };
let kit; const mats = () => (kit ||= { bit: dirty({ roughness: 0.68, metalness: 0.1 }, 0.5), shiny: dirty({ roughness: 0.3, metalness: 0.75, envMapIntensity: 1.3 }, 0.35), glass: STD({ vertexColors: true, transparent: true, opacity: 0.5, roughness: 0.04, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }), lamp: STD({ color: 0xf4f2ea, emissive: 0xfff0cf, emissiveIntensity: 0.35, roughness: 0.12, side: THREE.DoubleSide }), tail: STD({ ...RED, emissiveIntensity: 0.25 }), stop: STD({ ...RED, emissiveIntensity: 2.4 }), burnt: STD({ color: 0x1c1814, roughness: 1, metalness: 0.1, side: THREE.DoubleSide }), paint: {} });
const BOX = 5; // the class of the rear lights
/** a vehicle standing on y = 0 with its front to -z */
export function makeCar(data, kind) {
  const d = data[kind], k = mats(), g = new THREE.Group(), clean = kind === 'super' || kind === 'bike', paint = (k.paint[kind] ||= dirty({ color: d.paint, roughness: clean ? 0.24 : 0.4, metalness: clean ? 0.4 : 0.2, envMapIntensity: 1.2 }, clean ? 0.28 : 0.75)), of = [paint, k.bit, k.shiny, k.glass, k.lamp, k.tail]; g.rotation.order = 'YXZ';
  const mesh = (name, to) => { const geo = d.parts[name], m = new THREE.Mesh(geo, geo.classes.map(c => of[c])); m.castShadow = m.receiveShadow = true; to.add(m); return m; }, body = mesh('body', g);
  const wheels = d.wheels.map(([x, y, z, front, name]) => { const turn = new THREE.Group(), roll = new THREE.Group(); turn.position.set(x, y, z); turn.add(roll); const m = mesh(name || 'wheel', roll); if (!name && x < 0) m.rotation.y = Math.PI; g.add(turn); return { turn, roll, r: y, front }; });
  let ring = null; if (d.steer) { const h = new THREE.Group(); h.position.set(...d.steer.slice(0, 3)); h.rotation.x = d.steer[3]; ring = mesh('steer', h); g.add(h); }
  g.userData = { kind, body, wheels, ring, spin: 0, lights: body.geometry.classes.indexOf(BOX) }; return g;
}

export class Cars {
  constructor(scene, data) { this.scene = scene; this.data = data; this.list = new Map(); }
  /** `pose`: where a vehicle is on screen, between two steps of the rules */
  sync(m, pose, dt, fx, eye) {
    for (const c of m.cars) {
      let g = this.list.get(c.id); if (!g) { g = makeCar(this.data, c.kind); this.scene.add(g); this.list.set(c.id, g); } const q = pose(c), u = g.userData; g.visible = !eye || Math.hypot(q.x - eye.x, q.z - eye.z) < 260; u.time = (u.time || 0) + dt; const swim = (u.swim = (u.swim || 0) + ((c.swim ? 1 : 0) - (u.swim || 0)) * Math.min(1, dt * 3)), v = Math.abs(c.v), jig = Math.min(1, v / 6) * (c.dead ? 0 : 1);
      u.bank = (u.bank || 0) + ((c.kind === 'bike' ? -c.turn * Math.min(1, v / 7) * 1.5 + (v < 0.6 && c.seats[0] === null ? 0.16 : 0) : 0) - (u.bank || 0)) * Math.min(1, dt * 7);
      g.position.set(q.x, q.y + swim * 0.05 * Math.sin(u.time * 1.7), q.z); g.rotation.set(c.pitch + swim * (0.03 * Math.sin(u.time * 1.5) + v * 0.006) + 0.005 * Math.sin(u.spin * 0.9) * jig, q.yaw, c.roll + u.bank + swim * 0.035 * Math.sin(u.time * 1.1)); g.updateMatrixWorld(true);
      u.spin -= c.v * dt; for (const w of u.wheels) { w.roll.rotation.x = u.spin / w.r; if (w.front) w.turn.rotation.y += (-c.turn - w.turn.rotation.y) * Math.min(1, dt * 14); } if (u.ring) u.ring.rotation.z = -c.turn * 3.4;
      if (u.lights >= 0 && !c.dead) u.body.material[u.lights] = c.inp && (c.inp.brake || c.inp.mz * c.v < -0.5) ? kit.stop : kit.tail;
      if (c.dead && !u.burnt) { u.burnt = true; g.traverse(o => { if (o.isMesh) o.material = o.geometry.classes.map(() => kit.burnt); }); } u.t = (u.t || 0) + dt; if (u.t < 0.07) continue; u.t = 0;
      const box = this.data[c.kind].box, back = box[4], at = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z)), half = c.kind === 'bike' ? [0] : [-0.8, 0.8]; if (v > 1.2 && c.swim) for (const x of [-1.1, 0, 1.1]) { const p = at(x, 0.62, x ? -1.8 : 2.7); fx.puff(p.x, p.y, p.z, 2, [0.82, 0.9, 0.92, 0.5], { spread: 0.7, up: 0.9, size: 0.3 + v * 0.03, life: 0.7, grav: 3 }); }
      else if (v > 4) for (const x of half) { const p = at(x, 0.12, Math.abs(back) * 0.7); fx.puff(p.x, p.y, p.z, 1, [0.5, 0.41, 0.29, 0.3], { spread: 0.5, up: 0.5, size: 0.3 + v * 0.03, life: 0.9, grav: -0.2 }); }
      if (c.dead || c.hp < KINDS[c.kind].hp * 0.4) { const p = at(0, 0.9, c.kind === 'super' ? 1.4 : c.kind === 'bike' ? 0 : -1.2); fx.puff(p.x, p.y, p.z, 1, c.dead ? [0.05, 0.045, 0.04, 0.6] : [0.3, 0.3, 0.3, 0.45], { spread: 0.25, up: 1.1, size: 0.55, life: 1.6, grav: -1.3 }); if (c.dead) fx.puff(p.x, p.y - 0.1, p.z, 1, [1, 0.42, 0.08, 0.9], { spread: 0.45, up: 0.9, size: 0.28, life: 0.45, grav: -1 }); }
    }
  }
  get(id) { return this.list.get(id); }
  clear() { for (const g of this.list.values()) this.scene.remove(g); this.list.clear(); }
}
