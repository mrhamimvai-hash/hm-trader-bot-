import * as THREE from 'three'; import { put, merge, tint, softFoliage } from './geo.js'; import { cell } from './trees.js'; import { CHUNK } from '../sim/town.js';
/** Rice and grass around the visitor of the real district. It grows piece by piece (BLOCK x BLOCK metres), each piece always the same. */
export const BLOCK = 8, CELL = CHUNK * 32;
const mod = (a, b) => a - b * Math.floor(a / b), fract = v => v - Math.floor(v), hash = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** the number of a field, the same sum in the shader of the ground and here */
export const FIELD = 'float fieldNo(vec2 id){ return fract(mod(id.x, 61.) * .618034 + mod(id.y * 7. + id.x * 3., 53.) * .414214); }';
/** the field at a point (measured from the middle of its cell of 4 km): r < .4 green rice, < .62 nearly ripe, < .8 golden, else ploughed; rim: metres to the edge */
export function fieldAt(x, z) { const an = 0.35 + 0.25 * Math.sin(Math.floor(x / 400) * 3), u = (x * Math.cos(an) + z * Math.sin(an)) / 31, v = (z * Math.cos(an) - x * Math.sin(an)) / 19, b = Math.floor(v), w = u + mod(b, 2) * 0.4, a = Math.floor(w), r = fract(mod(a, 61) * 0.618034 + mod(b * 7 + a * 3, 53) * 0.414214), f = w - a, g = v - b; return { r, rim: Math.min(Math.min(f, 1 - f) * 31, Math.min(g, 1 - g) * 19), crop: r < 0.4 ? 'green' : r < 0.62 ? 'ripe' : r < 0.8 ? 'gold' : 'bare' }; }
const COLOR = { green: [0.58, 0.62, 0.46], ripe: [0.98, 0.86, 0.5], gold: [2.1, 1.2, 0.8] };
/** one of the eight pictures of tex/plants for every clump, given as a number for each: 0 lawn or rice, 1 high grass, 2 weeds, 3 flowers */
export const WHICH = 'attribute float which;\n', PICK = '#include <uv_vertex>\nvMapUv += vec2(which * .25, 0.);';
/** dark where it comes out of the ground */
export function foot(g) { tint(g); const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = p.getY(i) < 0.2 ? 0.45 : 1.05; c.setXYZ(i, k, k, k); } return g; }
export const wild = h => (h < 0.72 ? 0 : h < 0.82 ? 1 : h < 0.91 ? 2 : 3);

/** what grows on one piece of the district */
export function plants(town, bi, bj, S) {
  const x0 = bi * BLOCK, z0 = bj * BLOCK, cx = x0 + BLOCK / 2, cz = z0 + BLOCK / 2, out = [], crowd = town.crowd(cx, cz), region = town.region(cx, cz), [i, j] = town.chunkOf(cx, cz), lands = town.landsIn(i, j).filter(l => town.has(l.p, cx, cz)), ox = town.X0 + (Math.floor(i / 32) + 0.5) * CELL, oz = town.Z0 + (Math.floor(j / 32) + 0.5) * CELL, field = crowd < 0.14 && region < 0.14 && !lands.length, green = lands.some(l => l.k === 'green' || l.k === 'forest'), pitch = lands.some(l => l.k === 'pitch' || l.k === 'yard'), much = pitch ? 0.12 : green ? 0.85 : field ? 0.9 : Math.max(0, 0.85 - Math.max(0, crowd - 0.25) * 1.3); if (much <= 0.02) return out;
  const boxes = [], seen = new Set(); for (const q of [[-20, -20], [28, -20], [-20, 28], [28, 28]]) { const c = town.chunkOf(x0 + q[0], z0 + q[1]), k = c.join(); if (seen.has(k)) continue; seen.add(k); const [p, e] = town.housesIn(...c); for (let n = p; n < e; n++) { const h = town.house(n), R = Math.hypot(h.hx, h.hz) + 6.5; if (Math.abs(h.x - cx) < R && Math.abs(h.z - cz) < R) boxes.push([h.x, h.z, Math.cos(h.rot), Math.sin(h.rot), h.hx + 0.35, h.hz + 0.35]); } }
  const n = Math.round(BLOCK / S), s = BLOCK / n; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const u = bi * n + a, v = bj * n + b, x = x0 + (a + 0.15 + hash(u, v, 1) * 0.7) * s, z = z0 + (b + 0.15 + hash(u, v, 2) * 0.7) * s; const y = town.ground(x, z); if (y < -0.25) continue; if (boxes.some(([hx, hz, c, d, w, l]) => { const dx = x - hx, dz = z - hz; return Math.abs(dx * c - dz * d) < w && Math.abs(dx * d + dz * c) < l; })) continue; const q = town.roadAt(x, z, () => true), side = q ? q.d - q.line.w / 2 : 9; if (side < 0.45 + hash(u, v, 3) * 0.8) continue;
    let rice = null; if (field) { const k = fieldAt(x - ox, z - oz); if (k.rim > 0.75 && side > 1.6) { if (k.crop === 'bare') continue; rice = k.crop; } }
    if (!rice && hash(u, v, 4) > much) continue; const h = hash(u, v, 5), which = rice ? 0 : wild(hash(u, v, 8)), size = rice ? 1.15 + h * 0.3 : (0.26 + h * 0.3) * (which === 1 ? 1.5 : which ? 0.9 : 1), c = rice ? COLOR[rice] : which ? [0.58, 0.58, 0.55] : [0.60 + h * 0.2, 0.55 + h * 0.06, 0.52], m = 0.86 + hash(u, v, 6) * 0.28; out.push({ x, y: y - 0.02, z, size, turn: hash(u, v, 7) * 6.28, rice: !!rice, which, c: c.map(k => k * m) });
  }
  return out;
}

export class Crops {
  constructor(root, town, tex, quality) {
    this.town = town; this.R = quality.grassRange; this.S = quality.grassStep; this.per = Math.round(BLOCK / this.S) ** 2; this.wide = Math.ceil(this.R / BLOCK); const slots = (this.wide * 2 + 1) ** 2, quads = [0, 1].map(k => { const g = put(new THREE.PlaneGeometry(1, 0.62), 0, 0.28, 0, 0, (k * Math.PI) / 2), n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0); return foot(cell(g, 'plants', 0)); });
    const mat = (this.mat = softFoliage(new THREE.MeshStandardMaterial({ map: tex.plants, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, vertexColors: true }), '.09 * max(position.y, 0.)', 0.25)), sway = mat.onBeforeCompile; this.eye = { value: new THREE.Vector2() }; mat.onBeforeCompile = s => { s.uniforms.eye = this.eye; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 eye;' + WHICH).replace('#include <uv_vertex>', PICK).replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed *= 1. - smoothstep(${(this.R * 0.6).toFixed(1)}, ${this.R.toFixed(1)}, distance(instanceMatrix[3].xz, eye));`); sway(s); }; mat.customProgramCacheKey = () => 'crops' + this.R;
    const m = (this.mesh = new THREE.InstancedMesh(merge(quads), mat, slots * this.per)); const g = m.geometry; g.setAttribute('which', (this.which = new THREE.InstancedBufferAttribute(new Float32Array(slots * this.per), 1))); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(slots * this.per * 3), 3); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); this.root = root; this.free = Array.from({ length: slots }, (_, i) => i); this.on = new Map(); this.base = null; this.d = new THREE.Object3D();
  }
  /** at: a point of the district; `base`: the point near which the numbers are small; gives back how many pieces are still missing */
  update(at, base, time, work = 2) {
    this.mat.userData.time.value = time; if (!this.base || this.base.x !== base.x || this.base.z !== base.z) { this.base = { ...base }; this.mesh.position.set(base.x, 0, base.z); for (const [k, s] of this.on) this.clear(k, s); } this.eye.value.set(at.x - base.x, at.z - base.z); this.mesh.visible = at.y < 30; if (!this.mesh.visible) return 0;
    const ci = Math.floor(at.x / BLOCK), cj = Math.floor(at.z / BLOCK), W = this.wide; for (const [k, s] of this.on) if (Math.abs(s.i - ci) > W || Math.abs(s.j - cj) > W) this.clear(k, s); const todo = []; for (let i = ci - W; i <= ci + W; i++) for (let j = cj - W; j <= cj + W; j++) { const k = i * 65536 + j; if (this.on.has(k)) continue; const d = Math.hypot((i + 0.5) * BLOCK - at.x, (j + 0.5) * BLOCK - at.z); if (d < this.R + 5) todo.push([d, i, j, k]); } if (!todo.length) return 0; todo.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, k] of todo.slice(0, work)) this.sow(i, j, k); return Math.max(0, todo.length - work);
  }
  sow(i, j, k) { const slot = this.free.pop(); if (slot === undefined) return; const m = this.mesh, d = this.d, A = slot * this.per, list = plants(this.town, i, j, this.S); this.on.set(k, { slot, i, j }); m.instanceMatrix.array.fill(0, A * 16, (A + this.per) * 16); list.forEach((p, n) => { d.position.set(p.x - this.base.x, p.y, p.z - this.base.z); d.rotation.y = p.turn; d.scale.set(p.size * (p.rice ? 1 : 2), p.size, p.size * (p.rice ? 1 : 2)); d.updateMatrix(); m.setMatrixAt(A + n, d.matrix); m.instanceColor.setXYZ(A + n, ...p.c); this.which.setX(A + n, p.which); }); this.send(A); }
  clear(k, s) { this.on.delete(k); this.free.push(s.slot); const A = s.slot * this.per; this.mesh.instanceMatrix.array.fill(0, A * 16, (A + this.per) * 16); this.send(A); }
  send(A) { for (const [a, n] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3], [this.which, 1]]) { a.addUpdateRange(A * n, this.per * n); a.needsUpdate = true; } }
}
