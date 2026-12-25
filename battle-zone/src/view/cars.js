// The vehicles: light copies of our own models and of the Khronos "Car Concept" (see tools/cars/README.md), one file for all of them.
import * as THREE from 'three';
import { KINDS } from '../sim/cars.js'; import { put, merge, tint } from './geo.js';

/** how a vehicle takes the light. `pic`: bolts, gaps and treads (red, green) and how much daylight gets to a spot (blue), see tools/cars/bake.py;
 *  `sill`: mud thrown up from below; `film`: dust that settles on top; `deep`: dirt that stays in the grooves */
function finish(o, pic, { sill = 0, film = 0, deep = 0, flake = 0, physical = false, bump = 1 } = {}) {
  const m = new THREE[physical ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial']({ vertexColors: true, side: THREE.DoubleSide, normalMap: pic, envMap: sky, ...o }), F = v => v.toFixed(3); m.customProgramCacheKey = () => ['car', sill, film, deep, flake, bump].join();
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vU = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL, vU; float dirt, shade; float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i+e.yxx), f.x), mix(h3(i+e.xyx), h3(i+e.yyx), f.x), f.y), mix(mix(h3(i+e.xxy), h3(i+e.yxy), f.x), mix(h3(i+e.xyy), h3(i+e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { shade = texture2D(normalMap, vNormalMapUv).b; float a = n3(vL * 4.) * .5 + n3(vL * 17.) * .3 + n3(vL * 61.) * .2, low = smoothstep(.62, .12, vL.y + (a - .5) * .5);
        dirt = low * smoothstep(.25, .7, a) * ${F(sill)} + max(vU.y, 0.) * (.35 + .65 * a) * ${F(film)} + (1. - smoothstep(.25, .8, shade)) * (.4 + a * .6) * ${F(deep)}; dirt = clamp(dirt, 0., .92);
        diffuseColor.rgb *= .93 + a * .14; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .205, .14) * (.7 + a * .5), dirt); diffuseColor.rgb *= mix(.42, 1., shade); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (.9 + .2 * n3(vL * 9.)), .95, dirt);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - dirt;')
      .replace('#include <normal_fragment_maps>', `{ vec2 q = (texture2D(normalMap, vNormalMapUv).xy * 2. - 1.) * ${F(bump)}; vec3 w = normalize(tbn * vec3(q, sqrt(max(.05, 1. - dot(q, q))))); normal = w;
        ${flake ? `vec3 k = floor(vL * 900.); normal = normalize(w + (vec3(h3(k), h3(k + 7.), h3(k + 13.)) - .5) * ${F(flake)} * smoothstep(9., 2., length(vViewPosition)));` : ''} }`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal = nonPerturbedNormal;\n#endif').replace('#include <clearcoat_normal_fragment_maps>', '#ifdef USE_CLEARCOAT\n{ vec2 q = (texture2D(normalMap, vNormalMapUv).xy * 2. - 1.); clearcoatNormal = normalize(tbn * vec3(q, sqrt(max(.05, 1. - dot(q, q))))); }\n#endif')
      .replace('#include <aomap_fragment>', `float open = clamp(pow(shade, 1.3), 0., 1.); reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= smoothstep(.05, .85, shade); reflectedLight.directSpecular *= smoothstep(.0, .4, shade);
        #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= smoothstep(.1, .8, shade) * (1. - dirt); clearcoatSpecularDirect *= 1. - dirt;
        #endif`);
  }; return m;
}
/** glass shows the sky at a flat angle and the seats straight on */
function pane(o) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.4, roughness: 0.03, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMap: sky, envMapIntensity: 1.25, ...o }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float fres = pow(1. - abs(dot(normalize(vViewPosition), normal)), 4.); diffuseColor.a = clamp(diffuseColor.a + fres * .5 + max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)) * .9, 0., 1.);\n#include <opaque_fragment>'); }; return m; }

/** cars.bin -> { kind: { paint, wheels, steer, box, parts: { name: geometry } } } */
export function readCars(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let base = 4 + n; const pad = x => Math.ceil(x / 4) * 4;
  for (const k of Object.values(head)) for (const [name, p] of Object.entries(k.parts)) {
    const g = new THREE.BufferGeometry(); let at = base + p.at; const pos = new Float32Array(p.n * 3), raw = new Int16Array(buf.slice(at, at + p.n * 6)); for (let i = 0; i < pos.length; i++) pos[i] = (raw[i] / 32767) * p.scale; at += pad(p.n * 6);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, at, p.n * 3), 3, true)); at += pad(p.n * 3); { const uv = new Uint16Array(buf.slice(at, at + p.n * 4)); for (let i = 1; i < uv.length; i += 2) uv[i] = 65535 - uv[i]; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); } // counted from the top in the file, from the bottom here
     at += p.n * 4;
    const rgb = new Uint8Array(buf, at, p.n * 4), lin = new Float32Array(p.n * 3), c = new THREE.Color(); for (let i = 0; i < p.n; i++) { c.setRGB(rgb[i * 4] / 255, rgb[i * 4 + 1] / 255, rgb[i * 4 + 2] / 255, THREE.SRGBColorSpace); c.toArray(lin, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(lin, 3)); at += p.n * 4;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(at, at + p.i * 2)), 1)); p.groups.forEach(([cls, from, count], i) => g.addGroup(from, count, i)); g.computeBoundingSphere(); k.parts[name] = Object.assign(g, { classes: p.groups.map(q => q[0]) });
  } return head;
}
const STD = o => new THREE.MeshStandardMaterial(o), RED = { color: 0x6a0a07, emissive: 0xff2010, roughness: 0.12 };
let sky = null, rich = true, kit = {};
/** the light around the vehicles, and whether the phone can afford a second, glossy coat on the paint */
export function carLight(env, glossy = true) { sky = env; rich = glossy; kit = {}; }
const LOOK = { jeep: { coat: 0.45, soft: 0.26, rough: 0.55, sill: 0.8, film: 0.16 }, pickup: { sill: 0.62, film: 0.1 }, bike: { sill: 0.25, film: 0.04 }, amphi: { coat: 0.35, soft: 0.3, rough: 0.6, sill: 0.8, film: 0.18 }, super: { sill: 0.14, film: 0.02 } };
/** paints of the traffic: white, silver, grey, blue, green */
export const COATS = [0xd9d8d0, 0x8f9496, 0x2b2f33, 0x1d3f63, 0x23452f];
/** the paint of a car that goes its own way; null: the usual one of its kind */
export const coat = c => (c.ai ? [null, ...COATS][(c.id * 7) % 6] : null);
const SHIRT = [0xb9c4cc, 0x35506e, 0x7a2f2a, 0xd8d2c2, 0x3f5a3c], fellow = {};
/** somebody at the wheel of a car in the traffic: head, hair, shoulders and arms, as much as one sees through the glass */
export function driverGeo(kind, n = 0) {
  const [x, y, z] = KINDS[kind].seats[0], low = kind === 'super', shirt = SHIRT[n % SHIRT.length], skin = [0x8a5a3c, 0x6f452c, 0xa06d4a][n % 3], h = low ? 0.36 : 0.52, S = new THREE.SphereGeometry(1, 9, 6), ball = (sx, sy, sz, px, py, pz, c, rx = 0) => tint(put(S.clone().scale(sx, sy, sz), px, py, pz, rx), c), lean = low ? 0.5 : 0.12, at = (u, v) => [y + h + u * Math.cos(lean) - v * Math.sin(lean), z + u * Math.sin(lean) + v * Math.cos(lean)], [ty, tz] = at(0.16, 0), [ny, nz] = at(0.44, 0), [hy, hz] = [ny + 0.13, nz - 0.03];
  const arm = s => { const a = new THREE.Vector3(x + s * 0.2, ...at(0.32, 0)), b = new THREE.Vector3(x + s * 0.24, ty - 0.06, tz - 0.24), c = new THREE.Vector3(x + s * 0.15, ty + 0.08, tz - 0.47), bone = (p, q, r, col) => { const d = q.clone().sub(p), g = new THREE.CylinderGeometry(r * 0.85, r, d.length(), 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return tint(put(g, ...p.clone().add(q).multiplyScalar(0.5).toArray()), col); }; return [bone(a, b, 0.055, shirt), bone(b, c, 0.042, skin), ball(0.045, 0.045, 0.055, c.x, c.y, c.z, skin)]; };
  return merge([ball(0.2, 0.31, 0.125, x, ty, tz, shirt, -lean), ball(0.225, 0.09, 0.105, x, ...at(0.34, 0), shirt, -lean), ball(0.055, 0.09, 0.055, x, ny, nz, skin), ball(0.078, 0.112, 0.095, x, hy, hz, skin), ball(0.088, 0.09, 0.1, x, hy + 0.045, hz + 0.02, 0x15110e), ...arm(1), ...arm(-1)]);
}
const crew = (kind, n) => { const g = (fellow[kind + (n % 15)] ||= driverGeo(kind, n)); return new THREE.Mesh(g, (kit.crew ||= STD({ vertexColors: true, roughness: 0.85 }))); };
function finishPaint(kind, d, color) { const { coat = 1, soft = 0.035, rough = 0.38, sill, film } = LOOK[kind], pic = d.pic; return finish(rich ? { color, envMapIntensity: 1.25, roughness: rough, metalness: coat > 0.9 ? 0.45 : 0.1, clearcoat: coat, clearcoatRoughness: soft } : { color, roughness: coat > 0.9 ? 0.16 : 0.42, metalness: 0.15 }, pic, { sill, film, deep: 0.5, flake: coat > 0.9 && rich ? 0.07 : 0, physical: rich }); }
function mats(kind, d, colour = null) {
  if (colour !== null) return (kit[kind + colour] ||= { ...mats(kind, d), body: [finishPaint(kind, d, colour), ...mats(kind, d).body.slice(1)], wheel: mats(kind, d).wheel }); if (kit[kind]) return kit[kind]; const { sill, film } = LOOK[kind], pic = d.pic, common = (kit.common ||= { stop: STD({ ...RED, emissiveIntensity: 2.4 }), burnt: STD({ color: 0x1c1814, roughness: 1, metalness: 0.1, side: THREE.DoubleSide }), glass: pane(), lamp: STD({ color: 0xf4f2ea, emissive: 0xfff0cf, emissiveIntensity: 0.3, roughness: 0.06, metalness: 0.3, envMap: sky, envMapIntensity: 1.3, side: THREE.DoubleSide }), tail: STD({ ...RED, emissiveIntensity: 0.2, envMap: sky }) });
  const paint = finishPaint(kind, d, d.paint);
  const bit = finish({ roughness: 0.62, metalness: 0 }, pic, { sill: sill * 0.8, film: film * 1.4, deep: 0.35 }), shiny = finish({ roughness: 0.2, metalness: 0.95 }, pic, { sill: sill * 0.4, film: film * 0.4, deep: 0.5 }), tyre = finish({ roughness: 0.86, metalness: 0 }, pic, { deep: 0.35 + sill * 0.5, film: 0, bump: 1.25 }), rim = finish({ roughness: 0.27, metalness: 0.9 }, pic, { deep: 0.35 + sill * 0.3 });
  return (kit[kind] = { body: [paint, bit, shiny, common.glass, common.lamp, common.tail], wheel: [paint, tyre, rim, common.glass, common.lamp, common.tail] });
}
const BOX = 5, FAR = 38; // the class of the rear lights; from this many metres on, a vehicle is drawn with few triangles
/** a vehicle standing on y = 0 with its front to -z */
export function makeCar(data, kind, paint = null) {
  const d = data[kind], k = mats(kind, d, paint), g = new THREE.Group(), meshes = []; g.rotation.order = 'YXZ';
  const mesh = (name, to, of = k.body) => { const lod = [d.parts[name], d.parts[name + '_far'] || d.parts[name]].map(geo => [geo, geo.classes.map(c => of[c])]), m = new THREE.Mesh(...lod[0]); m.castShadow = m.receiveShadow = true; m.userData.lod = lod; meshes.push(m); to.add(m); return m; }, body = mesh('body', g);
  const wheels = d.wheels.map(([x, y, z, front, name]) => { const turn = new THREE.Group(), roll = new THREE.Group(); turn.position.set(x, y, z); turn.add(roll); const m = mesh(name || 'wheel', roll, k.wheel); if (!name && x < 0) m.rotation.y = Math.PI; g.add(turn); return { turn, roll, r: y, front }; });
  let ring = null; if (d.steer) { const h = new THREE.Group(); h.position.set(...d.steer.slice(0, 3)); h.rotation.x = d.steer[3]; ring = mesh('steer', h); g.add(h); }
  g.userData = { kind, body, wheels, ring, spin: 0, far: 0, meshes }; return g;
}
/** the light copy far away, the full one near */
function detail(g, far) { const u = g.userData, f = far > FAR + (u.far ? -4 : 0) ? 1 : 0; if (f === u.far) return; u.far = f; for (const m of u.meshes) { const [geo, of] = m.userData.lod[f]; m.geometry = geo; m.material = u.burnt ? of.map(() => kit.common.burnt) : of; } u.lit = null; }

export class Cars {
  constructor(scene, data) { this.scene = scene; this.data = data; this.list = new Map(); }
  /** `pose`: where a vehicle is on screen, between two steps of the rules */
  sync(m, pose, dt, fx, eye) {
    for (const [id, g] of this.list) if (!m.cars.some(c => c.id === id)) { this.scene.remove(g); this.list.delete(id); }
    for (const c of m.cars) {
      if (c.crew) continue; // rickshaws and autos: streetlife.js
      let g = this.list.get(c.id); if (!g) { g = makeCar(this.data, c.kind, coat(c)); if (c.ai) g.add((g.userData.man = crew(c.kind, c.id))); this.scene.add(g); this.list.set(c.id, g); } const q = pose(c), u = g.userData; const away = eye ? Math.hypot(q.x - eye.x, q.z - eye.z) : 0; g.visible = away < 260; detail(g, away); if (u.man) u.man.visible = !!c.ai && away < 45; u.time = (u.time || 0) + dt; const swim = (u.swim = (u.swim || 0) + ((c.swim ? 1 : 0) - (u.swim || 0)) * Math.min(1, dt * 3)), v = Math.abs(c.v), jig = Math.min(1, v / 6) * (c.dead ? 0 : 1);
      u.bank = (u.bank || 0) + ((c.kind === 'bike' ? -c.turn * Math.min(1, v / 7) * 1.5 + (v < 0.6 && c.seats[0] === null ? 0.16 : 0) : 0) - (u.bank || 0)) * Math.min(1, dt * 7);
      g.position.set(q.x, q.y + swim * 0.05 * Math.sin(u.time * 1.7), q.z); g.rotation.set(c.pitch + swim * (0.03 * Math.sin(u.time * 1.5) + v * 0.006) + 0.005 * Math.sin(u.spin * 0.9) * jig, q.yaw, c.roll + u.bank + swim * 0.035 * Math.sin(u.time * 1.1)); g.updateMatrixWorld(true);
      u.spin -= c.v * dt; for (const w of u.wheels) { w.roll.rotation.x = u.spin / w.r; if (w.front) w.turn.rotation.y += (-c.turn - w.turn.rotation.y) * Math.min(1, dt * 14); } if (u.ring) u.ring.rotation.z = -c.turn * 3.4;
      if (!c.dead) { const lit = !!(c.inp && (c.inp.brake || c.inp.mz * c.v < -0.5)), i = u.body.geometry.classes.indexOf(BOX); if (i >= 0 && lit !== u.lit) { u.lit = lit; u.body.material = u.body.material.slice(); u.body.material[i] = lit ? kit.common.stop : kit.common.tail; } }
      if (c.dead && !u.burnt) { u.burnt = true; for (const o of u.meshes) o.material = o.geometry.classes.map(() => kit.common.burnt); } u.t = (u.t || 0) + dt; if (u.t < 0.07) continue; u.t = 0;
      const box = this.data[c.kind].box, back = box[4], at = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z)), half = c.kind === 'bike' ? [0] : [-0.8, 0.8]; if (v > 1.2 && c.swim) for (const x of [-1.1, 0, 1.1]) { const p = at(x, 0.62, x ? -1.8 : 2.7); fx.puff(p.x, p.y, p.z, 2, [0.82, 0.9, 0.92, 0.5], { spread: 0.7, up: 0.9, size: 0.3 + v * 0.03, life: 0.7, grav: 3 }); }
      else if (v > 4) for (const x of half) { const p = at(x, 0.12, Math.abs(back) * 0.7); fx.puff(p.x, p.y, p.z, 1, [0.5, 0.41, 0.29, 0.3], { spread: 0.5, up: 0.5, size: 0.3 + v * 0.03, life: 0.9, grav: -0.2 }); }
      if (c.dead || c.hp < KINDS[c.kind].hp * 0.4) { const p = at(0, 0.9, c.kind === 'super' ? 1.4 : c.kind === 'bike' ? 0 : -1.2); fx.puff(p.x, p.y, p.z, 1, c.dead ? [0.05, 0.045, 0.04, 0.6] : [0.3, 0.3, 0.3, 0.45], { spread: 0.25, up: 1.1, size: 0.55, life: 1.6, grav: -1.3 }); if (c.dead) fx.puff(p.x, p.y - 0.1, p.z, 1, [1, 0.42, 0.08, 0.9], { spread: 0.45, up: 0.9, size: 0.28, life: 0.45, grav: -1 }); }
    }
  }
  get(id) { return this.list.get(id); }
  clear() { for (const g of this.list.values()) this.scene.remove(g); this.list.clear(); }
}
