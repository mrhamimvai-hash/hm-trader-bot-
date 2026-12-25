// The trees and bushes of Bangladesh: wood out of tapered tubes, leaves out of pictures of real twigs (tools/nature/cut.py) that grow where the wood ends.
import * as THREE from 'three'; import { rng, clamp } from '../sim/rng.js'; import { cyl, tint, put, merge } from './geo.js';

/** columns and rows of the pictures tex/rain, tex/mango, tex/fronds, tex/plants; a stalk stands in the middle of the lower edge of its cell */
export const CELLS = { rain: [3, 2], mango: [3, 2], fronds: [5, 1], plants: [4, 2] };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export function cell(g, kind, k) { const [c, r] = CELLS[kind], uv = g.attributes.uv, i = k % c, j = Math.floor(k / c) % r; for (let q = 0; q < uv.count; q++) uv.setXY(q, (i + 0.012 + uv.getX(q) * 0.976) / c, 1 - (j + 1 - uv.getY(q) * 0.99) / r); return g; }
/** normals as if the leaves were one round body: that is how a tree catches the light */
export function up(g, cx, cy, cz, lift = 0) { const p = g.attributes.position, n = g.attributes.normal, v = V(0, 0, 0); for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - cx, p.getY(i) - cy, p.getZ(i) - cz).normalize(); v.y += lift; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; }
/** a tapered tube along a curve; `flare`: how much wider the foot of a trunk is */
export function limb(points, r0, r1, seg = 8, { flare = 0, steps = 3, color } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => (p.isVector3 ? p : V(...p)))), n = Math.max(2, Math.round(points.length * steps)), g = new THREE.TubeGeometry(c, n, 1, seg), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength(), round = Math.max(1, Math.round((r0 * 6.28) / 1.3));
  for (let i = 0; i <= n; i++) { const t = i / n, o = c.getPointAt(t), k = r0 + (r1 - r0) * t; for (let j = 0; j <= seg; j++) { const q = i * (seg + 1) + j, a = (j / seg) * 6.283, f = k * (1 + flare * Math.max(0, 1 - t * 3.2) ** 2 * (0.65 + 0.35 * Math.sin(a * 4 + 1))); p.setXYZ(q, o.x + (p.getX(q) - o.x) * f, o.y + (p.getY(q) - o.y) * f, o.z + (p.getZ(q) - o.z) * f); uv.setXY(q, (j / seg) * round, t * L * 0.75); } } return tint(g, color);
}
/** a twig: from `p` towards `d`, w wide and h long, its tip hanging a little */
function twig(kind, k, p, d, w, h, roll, sag, tone, n = 2) {
  const y = d.clone().normalize(), x = V(Math.cos(roll), 0, Math.sin(roll)).addScaledVector(y, -(Math.cos(roll) * y.x + Math.sin(roll) * y.z)).normalize(), g = new THREE.PlaneGeometry(w, h, 1, n), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getX(i), t = a.getY(i) / h + 0.5, s = t * h; a.setXYZ(i, p.x + x.x * u + y.x * s, p.y + x.y * u + y.y * s - sag * t * t, p.z + x.z * u + y.z * s); } return tint(cell(g, kind, k), tone);
}
const bow = (c, t) => new THREE.CatmullRomCurve3(c).getPointAt(clamp(t, 0, 1));

/** where the wood and the twigs of a broad tree are */
function plan(kind, seed) {
  const r = rng(seed * 31 + 7), wood = [], twigs = []; const add = (p, d, s) => twigs.push({ p, d, s, k: Math.floor(r() * 6), roll: r() * 6.28 });
  if (kind === 'rain') { // শিরীষ: a short thick trunk, long crooked arms and a roof of leaves
    const fork = 2.9 + r() * 0.5, lean = V((r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9); wood.push([[V(0, -0.9, 0), V(lean.x * 0.15, 0.7, lean.z * 0.15), V(lean.x * 0.5, 1.9, lean.z * 0.5), V(lean.x, fork + 0.5, lean.z)], 0.54, 0.38, 11, 0.75]);
    for (let i = 0; i < 6; i++) { const mid = i === 5, a = i * 1.257 + r() * 0.5, R = mid ? 2.2 : 5.3 + r() * 1.3, top = mid ? 9.6 : 7.4 + r() * 1.5, u = V(Math.cos(a), 0, Math.sin(a)), s = V(-u.z, 0, u.x), w = (r() - 0.5) * 1.5, at = (t, y, q) => V(lean.x + u.x * R * t + s.x * q, y, lean.z + u.z * R * t + s.z * q), arm = [at(0, fork - 0.5 + r() * 0.5, 0), at(0.2, fork + 1.4 + r() * 0.5, w * 0.4), at(0.52, fork + (top - fork) * 0.66, -w * 0.5), at(0.8, fork + (top - fork) * 0.86, w * 0.5), at(1.08, top, w)]; wood.push([arm, 0.30 + r() * 0.05, 0.05, 7, 0]);
      for (let k = 0; k < 6; k++) { const t = 0.42 + k * 0.105, o = bow(arm, t), q = (k % 2 ? 1 : -1) * (0.75 + r() * 0.5), L = 2.3 + r() * 0.9, d = u.clone().multiplyScalar(0.55).addScaledVector(s, q).add(V(0, 0.42 + r() * 0.35, 0)).normalize(), e = o.clone().addScaledVector(d, L), m = o.clone().lerp(e, 0.5).add(V(0, -0.18, 0)); wood.push([[o, m, e], 0.10, 0.025, 4, 0]); for (let n = 0; n < 5; n++) { const f = 0.42 + n * 0.145, b = bow([o, m, e], f); add(b, d.clone().add(V((r() - 0.5) * 1.6, 0.25 + r() * 0.5, (r() - 0.5) * 1.6)), 1.75 + r() * 0.6); } }
      const e = arm[4]; for (let n = 0; n < 3; n++) add(e, u.clone().multiplyScalar(mid ? 0.2 : 0.8).add(V((r() - 0.5) * 1.4, 0.4 + r() * 0.6, (r() - 0.5) * 1.4)), 2.4); }
  } else if (kind === 'mango') { // a dense dark dome
    const fork = 1.9 + r() * 0.4; wood.push([[V(0, -0.8, 0), V(0.05, 0.6, 0.03), V(-0.06, 1.5, 0.05), V(0.05, fork + 0.9, 0)], 0.40, 0.25, 10, 0.45]);
    for (let i = 0; i < 7; i++) { const a = (i / 6) * 6.283 + r() * 0.6, mid = i === 6, d = mid ? 0.2 : 1.9 + r() * 0.6, h = mid ? 5.4 : 3.9 + r() * 0.8, u = V(Math.cos(a), 0, Math.sin(a)); wood.push([[V(0, fork - 0.2 + r() * 0.5, 0), V(u.x * d * 0.45, h - 1.1, u.z * d * 0.45), V(u.x * d, h, u.z * d)], 0.17, 0.04, 6, 0]); }
    for (let i = 0; i < 104; i++) { const y = 1 - 1.55 * ((i + 0.5) / 104), q = Math.sqrt(1 - y * y), a = i * 2.39996 + r() * 0.4, o = V(Math.cos(a) * q, y, Math.sin(a) * q), f = i % 4 ? 0.62 : 0.3, p = V(o.x * 2.7 * f, 4.35 + o.y * 1.9 * f, o.z * 2.7 * f); add(p, o.clone().multiplyScalar(0.8).add(V((r() - 0.5) * 0.6, 0.75 + r() * 0.3, (r() - 0.5) * 0.6)), 1.35 + r() * 0.4); }
  } else { // sal: tall and straight, its leaves high up
    wood.push([[V(0, -0.8, 0), V(0.04, 2.5, 0.02), V(-0.05, 5.5, 0.04), V(0.06, 9.4, 0)], 0.3, 0.07, 8, 0.25]); for (let i = 0; i < 9; i++) { const a = i * 2.4, h = 4.7 + i * 0.52, d = 1.9 - i * 0.13, u = V(Math.cos(a), 0, Math.sin(a)), o = V(0, h - 0.6, 0), e = V(u.x * d, h + 0.35, u.z * d); wood.push([[o, o.clone().lerp(e, 0.5), e], 0.08, 0.025, 4, 0]); for (let n = 0; n < 7; n++) add(o.clone().lerp(e, 0.45 + n * 0.09), u.clone().add(V((r() - 0.5) * 1.8, 0.2 + r() * 0.8, (r() - 0.5) * 1.8)), 1.3 + r() * 0.4); } for (let n = 0; n < 7; n++) add(V(0, 8.7 + r() * 0.6, 0), V((r() - 0.5) * 1.6, 0.7 + r() * 0.5, (r() - 0.5) * 1.6), 1.4);
  }
  return { wood, twigs };
}
const HEART = { rain: [5.4, 6.4, 4.2], mango: [3.2, 3.0, 3.1], sal: [6.4, 2.2, 3.2] }, SHEET = { rain: 'rain', mango: 'mango', sal: 'mango' };
/** deep in the crown it is dark, on its roof it is bright */
function shade(kind, p, s = 0) { const [cy, rx, ry] = HEART[kind], q = Math.hypot(p.x / rx, Math.max(0, p.y - cy) / ry, p.z / rx), k = 0.52 + 0.48 * clamp(q * 0.95 + s, 0, 1); return new THREE.Color(k * 0.98, k, k * 0.92); }
function leaves(kind, twigs, big = 1) { const out = []; for (const t of twigs) { const s = t.s * big, d = t.d.clone().normalize(), tip = t.p.clone().addScaledVector(d, s * 0.7), g = twig(SHEET[kind], t.k, t.p, d, s * (kind === 'rain' ? 1.02 : 0.86), s * 1.08, t.roll, s * (kind === 'rain' ? 0.18 : 0.05), shade(kind, tip), big > 1 ? 1 : 2); out.push(up(g, 0, HEART[kind][0] - 1.4, 0, 0.35)); } return out; }
/** `lite`: the same tree for some way off, with half the twigs and thin branches */
function broad(kind, seed, lite) { const { wood, twigs } = plan(kind, seed); if (lite) return [merge(wood.filter(([, a], i) => a > 0.11 || i % 2).map(([p, a, b, n, flare]) => limb(p, a, b, n > 9 ? 6 : n > 4 ? 4 : 3, { flare, steps: n > 9 ? 1.25 : 0.8 }))), merge(leaves(kind, twigs.filter((_, i) => i % 2 === 0), 1.36))]; return [merge(wood.map(([p, a, b, n, flare]) => limb(p, a, b, n, { flare, steps: n > 6 ? 3 : n > 5 ? 2 : 1 }))), merge(leaves(kind, twigs))]; }
export const rainTree = (seed, lite) => broad('rain', seed, lite), mangoTree = (seed, lite) => broad('mango', seed, lite), salTree = (seed = 1, lite) => broad('sal', seed, lite);
/** three lists of the trees: near, middle and far, for the distances R */
export function byDistance(list, at, R) { const o = [[], [], []]; for (const t of list) { const d = Math.hypot(t.x - at.x, t.z - at.z); o[d < R[0] ? 0 : d < R[1] ? 1 : 2].push(t); } return o; }

/** a long leaf that rises and bends down again: k-th picture of tex/fronds, folded along its rib */
function frond(k, top, a, L, W, rise, bend, fold, tone, n = 7) {
  const g = new THREE.PlaneGeometry(1, 1, 2, n), p = g.attributes.position, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = p.getY(i) + 0.5, x = Math.sin(t * bend) / bend * L * Math.cos(rise), y = Math.sin(rise) * t * L - (1 - Math.cos(t * bend)) / bend * L * 0.9 - Math.abs(u) * W * fold * 0.5, z = u * W * 0.5 * Math.sqrt(1 - fold * fold * 0.6); p.setXYZ(i, top.x + x * c - z * s, top.y + y, top.z + x * s + z * c); } cell(g, 'fronds', k); up(g, top.x, top.y - 1.6, top.z, 0.35); return tint(g, tone);
}
export function palmTree(lite, far) { // a coconut palm
  const r = rng(12), top = V(0.75, 7.3, 0.2), wood = [limb([[0, -0.8, 0], [0.02, 1.2, 0], [0.16, 4.2, 0.05], [top.x, top.y, top.z]], 0.17, 0.10, far ? 3 : lite ? 5 : 8, { flare: 0.9, steps: far ? 0.75 : lite ? 1 : 4, color: 0xd9d2c4 })], leaf = [];
  for (let i = 0; i < 19; i += far ? 2 : 1) { const q = i / 18, old = q > 0.93; leaf.push(frond(old ? 2 : 0, top, i * 2.4, 3.3 + r() * 0.5, 1.15, 1.25 - q * 1.75, 1.15 + q * 0.5, 0.55, old ? 0x8a7862 : new THREE.Color(0.8, 0.86, 0.7).multiplyScalar(1 - q * 0.22), far ? 2 : lite ? 3 : 7)); }
  if (!lite) for (let i = 0; i < 7; i++) wood.push(put(tint(new THREE.SphereGeometry(0.13, 7, 6).scale(1, 1.25, 1), i % 3 ? 0x8fb044 : 0xb0924c), top.x + Math.cos(i * 0.9) * 0.24, top.y - 0.22 - (i % 2) * 0.12, top.z + Math.sin(i * 0.9) * 0.24)); return [merge(wood), merge(leaf)];
}
export function royalPalm(lite, far) { // the straight pale palms along the drives of old houses
  const r = rng(4), top = V(0, 8.3, 0), wood = [limb([[0, -0.6, 0], [0, 1.5, 0], [0, 4.2, 0], [0, 7.1, 0]], 0.25, 0.17, lite ? 5 : 10, { flare: 0.35, steps: lite ? 0.75 : 2, color: 0xffffff }), limb([[0, 7, 0], [0, 7.7, 0], [0, 8.4, 0]], 0.17, 0.07, lite ? 4 : 9, { steps: lite ? 1 : 3, color: 0x86b04a })], leaf = [];
  for (let i = 0; i < 15; i += far ? 2 : 1) { const q = i / 14; leaf.push(frond(1, top, i * 2.4, 2.9 + r() * 0.4, 0.95, 1.2 - q * 1.35, 1.2 + q * 0.4, 0.4, new THREE.Color(1.1, 1.15, 1.0).multiplyScalar(1 - q * 0.2), far ? 2 : lite ? 3 : 7)); } return [merge(wood), merge(leaf)];
}
export function bananaPlant(lite, far) {
  const r = rng(9), wood = [], leaf = []; for (const [x, z, h] of [[0, 0, 2.5], [0.62, 0.35, 1.9], [-0.35, 0.6, 1.4]]) { const top = V(x, h, z); wood.push(limb([[x, -0.4, z], [x, h * 0.5, z], [x, h + 0.1, z]], 0.13, 0.05, far ? 3 : lite ? 4 : 7, { steps: lite ? 0.7 : 3, color: 0x9db06a })); const n = h > 2 ? 8 : 6; for (let i = 0; i < n; i += far ? 3 : 1) { const q = i / (n - 1); leaf.push(frond(q > 0.55 ? 4 : 3, top, i * 2.4 + x * 5, (1.5 + r() * 0.35) * (0.62 + h * 0.17), 0.52, 1.35 - q * 0.95, 1.3 + q * 0.5, 0.25, new THREE.Color(0.95, 1, 0.9).multiplyScalar(1 - q * 0.15), lite ? 2 : 5)); } } return [merge(wood), merge(leaf)];
}
/** a clump of bamboo; its leaves are tex/bamboo */
export function bambooClump(lite) {
  const r = rng(21), wood = [], leaf = []; for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = r() * 0.55, x = Math.cos(a) * d, z = Math.sin(a) * d, ox = x * 4.4 + (r() - 0.5) * 1.6, oz = z * 4.4 + (r() - 0.5) * 1.6, h = 5.5 + r() * 2.8; wood.push(limb([[x, -0.6, z], [x * 1.2, h * 0.5, z * 1.2], [x + ox, h, z + oz]], 0.055, 0.02, lite ? 3 : 5, { steps: lite ? 1 : 3 })); for (let k = 0; k < 7; k++) { const t = 0.38 + r() * 0.62, q = put(new THREE.PlaneGeometry(1.5, 1.5), x + ox * t * t + (r() - 0.5) * 1.5, h * t, z + oz * t * t + (r() - 0.5) * 1.5, r() * 6, r() * 6, r() * 6); up(q, 0, 3, 0, 0.3); if (!lite || k % 2) leaf.push(tint(q)); } } return [merge(wood), merge(leaf)];
}
/** three pictures of a bush through one another: 4 round, 5 a trimmed hedge, 6 hibiscus, 7 bougainvillea */
export function bush(k, w = 1.25, h = 1.15) { return merge([0, 1, 2].map(i => { const a = (i * Math.PI) / 3 + 0.2, g = cell(new THREE.PlaneGeometry(w, h).translate(0, h / 2 - 0.05, 0).rotateY(a), 'plants', k); return tint(up(g, 0, h * 0.1, 0, 0.5)); })); }

/** a spot of a leaf picture that is not see-through, so that a trunk can be drawn with the leaves in one go */
function solidSpot(tex) { const im = tex?.image; if (!im || typeof document === 'undefined') return [0.5, 0.5]; const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.drawImage(im, 0, 0, n, n); const a = x.getImageData(0, 0, n, n).data; let best = [0.5, 0.5], s = -1; for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { let m = 0; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) m += a[((j + q) * n + i + r) * 4 + 3]; if (m > s) { s = m; best = [(i + 0.5) / n, tex.flipY ? 1 - (j + 0.5) / n : (j + 0.5) / n]; } } return best; }
/** the same trees from far away: a trunk and a few big twigs in one piece */
export function farTree(kind, tex) {
  const make = { palm: palmTree, royal: royalPalm, banana: bananaPlant }[kind]; if (make) { const [w, l] = make(true, true), [a, b] = solidSpot(tex), uv = w.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, a, b); return merge([l, w]); }
  let leaf, H = 5.6; if (kind === 'bamboo') { const r = rng(5); leaf = []; for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 1 - 2 * ((i + 0.5) / 8), q = Math.sqrt(1 - y * y); leaf.push(tint(up(put(new THREE.PlaneGeometry(2.9, 2.9), Math.cos(a) * q * 1.1, 5 + y * 1.8, Math.sin(a) * q * 1.1, r() * 6, r() * 6, r() * 6), 0, 3.4, 0, 0.2))); } }
  else { const { twigs } = plan(kind, 1), step = { rain: 8, mango: 7, sal: 6 }[kind], big = { rain: 2.2, mango: 1.55, sal: 1.8 }[kind]; H = { rain: 6.4, mango: 3.8, sal: 8 }[kind]; leaf = leaves(kind, twigs.filter((t, i) => i % step === 2 || (t.p.y > H + 1.6 && i % step === 5)).map(t => ({ ...t, p: t.p.clone().multiply(V(0.8, 0.86, 0.8)).add(V(0, 0.3, 0)) })), big); }
  const w0 = put(cyl(kind === 'sal' ? 0.16 : 0.24, kind === 'rain' ? 0.6 : 0.4, H + 0.8, 5, 0x9a6a50), 0, H / 2 - 0.4, 0), [su, sv] = solidSpot(tex), uv = w0.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, su, sv); return merge([...leaf, w0]);
}
