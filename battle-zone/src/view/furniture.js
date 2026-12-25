// What stands along the real streets: red and white kerbs, the green strip in the middle, lamps, benches, bushes, boats; and the fronts of the famous old houses.
import * as THREE from 'three'; import { rng, clamp } from '../sim/rng.js'; import { CHUNK, USE } from '../sim/town.js'; import { box, cyl, put, merge, tint } from './geo.js'; import { bush } from './trees.js';

/** numbers for the shader of the houses, see townview.js */
export const FRONT = { red: 9, palace: 10 };
const RED = /আনন্দ মোহন|Zilla School|Medical College$|Nasirabad College|Nazirabad|নজরুল কলেজ|Government College|govt\. College|Nursing College|Muminunnisa/i, PALACES = [[-222, -554, 220], [-14823, -1125, 450], [16719, -561, 450]], made = new WeakMap(); // Shashi Lodge, the houses of the zamindars of Muktagachha and Gouripur
/** number of a house -> front; the palaces are the greatest houses near the places where they stand in truth */
export function oldFronts(town) {
  if (made.has(town)) return made.get(town); const m = new Map(); for (const id of town.marked) { const h = town.house(id); if (h.kind === USE.station || RED.test(town.markOf(id))) m.set(id, FRONT.red); }
  for (const [x, z, R] of PALACES) { const a = town.chunkOf(x - R, z - R), b = town.chunkOf(x + R, z + R); let best = null, s = 0; for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) { const [p, q] = town.housesIn(i, j); for (let k = p; k < q; k++) { const h = town.house(k), v = h.hx * h.hz * (h.floors < 4 ? 1 : 0.4) * (1 - 0.6 * Math.hypot(h.x - x, h.z - z) / R); if (v > s && (h.kind === USE.home || h.kind === USE.hall || h.kind === USE.school) && !m.has(k)) { s = v; best = k; } } } if (best !== null) m.set(best, FRONT.palace); }
  made.set(town, m); return m;
}
const joined = (a, b) => { if (a.w !== b.w) return false; const p = a.pts, q = b.pts, e = (i, j) => Math.abs(p[i] - q[j]) + Math.abs(p[i + 1] - q[j + 1]) < 1; return e(0, 0) || e(0, q.length - 2) || e(p.length - 2, 0) || e(p.length - 2, q.length - 2); };
/** calls f(x, z, rx, rz, s) every `d` metres along a line; rx, rz points to its right */
function walk(l, s0, d, f) { let n = 0; for (let s = s0; s < l.len; s += d) { while (n + 2 < l.at.length && l.at[n + 1] < s) n++; const t = (s - l.at[n]) / (l.at[n + 1] - l.at[n] || 1), ax = l.pts[n * 2], az = l.pts[n * 2 + 1], dx = l.pts[n * 2 + 2] - ax, dz = l.pts[n * 2 + 3] - az, L = Math.hypot(dx, dz) || 1; f(ax + dx * t, az + dz * t, -dz / L, dx / L, s); } }

/** the furniture of one square of the district */
export function furnish(town, i, j) {
  const o = { kerb: [], strip: [], young: [], lamp: [], bench: [], bush: [] }, x0 = town.X0 + i * CHUNK, z0 = town.Z0 + j * CHUNK, here = (x, z) => x >= x0 && x < x0 + CHUNK && z >= z0 && z < z0 + CHUNK, city = (x, z) => town.region(x, z) > 0.2 && town.crowd(x, z) > 0.06, r = rng(i * 5381 + j * 7717 + 3), trees = town.treesIn(i, j), away = (x, z, d) => trees.every(t => (t.x - x) ** 2 + (t.z - z) ** 2 > d * d);
  for (const l of town.linesIn(i, j)) {
    if (l.w < 6 || l.kind === 'rail' || l.rise > 0.6) continue; const hw = l.w / 2, other = e => e !== l && e.kind !== 'rail' && !joined(l, e), clear = (x, z, m) => { const q = town.roadAt(x, z, other); return !q || q.d > q.line.w / 2 + m; }, side = l.id % 2 ? -1 : 1, mid = l.w > 9;
    walk(l, 1, 2, (x, z, rx, rz, s) => { if (!here(x, z) || !city(x, z)) return; const rot = Math.atan2(rx, rz); for (const e of [-1, 1]) { const X = x + rx * e * (hw + 0.12), Z = z + rz * e * (hw + 0.12); if (clear(X, Z, 1.2) && town.wall(X, Z, 1) > 0.2 && town.ground(X, Z) > -0.1) o.kerb.push({ x: X, z: Z, rot, line: l }); }
      if (mid && s > 7 && s < l.len - 7 && clear(x, z, 6)) { o.strip.push({ x, z, rot }); for (const e of [-1, 1]) o.kerb.push({ x: x + rx * e * 0.62, z: z + rz * e * 0.62, rot, line: l }); const n = Math.round((s - 1) / 2); if (n % 17 === 4) o.lamp.push({ x, z, rot, two: true, mid: true }); else if (n % 4 === 0) o.young.push({ x, z, turn: s, size: 0.40 + (n % 5) * 0.025 }); else if (n % 2) o.bush.push({ x, z, turn: s * 3, size: 0.62, k: [6, 4, 7, 4][(n >> 1) % 4], mid: true }); } });
    if (!mid) walk(l, 29, 34, (x, z, rx, rz) => { const X = x + rx * side * (hw + 0.5), Z = z + rz * side * (hw + 0.5); if (here(X, Z) && city(x, z) && clear(X, Z, 0.6) && town.wall(X, Z, 1) > 0.25 && town.ground(X, Z) > -0.1 && away(X, Z, 0.9) && (town.roadAt(X, Z)?.d ?? 99) > hw + 0.3) o.lamp.push({ x: X, z: Z, rot: Math.atan2(rx * side, rz * side) }); });
  }
  for (const l of town.linesIn(i, j)) { if (l.w < 3.5 || l.kind === 'rail' || l.kind === 'track' || l.rise > 0.6) continue; const q = rng(l.id * 17 + 5); walk(l, 12, 17, (x, z, rx, rz) => { const e = q() < 0.5 ? -1 : 1, go = q() < 0.4, X = x + rx * e * (l.w / 2 + 2.1), Z = z + rz * e * (l.w / 2 + 2.1); if (!go || !here(X, Z) || !city(X, Z) || town.wall(X, Z, 3) < 1.6 || town.ground(X, Z) < -0.1 || !away(X, Z, 1.6)) return; const a = town.roadAt(X, Z, () => true); if (a && a.d < a.line.w / 2 + 0.9) return; o.bench.push({ x: X, z: Z, rot: Math.atan2(-rx * e, -rz * e) }); }); }
  // bushes and flowers at the walls of the houses and in the parks
  const [p, q] = town.housesIn(i, j), put = (x, z) => { if (!here(x, z) || town.ground(x, z) < -0.05 || !away(x, z, 1) || o.bush.length > 90) return; const w = town.wall(x, z, 2); if (w < 0.55) return; const a = town.roadAt(x, z, () => true); if (a && a.d < a.line.w / 2 + 1) return; const h = r(); o.bush.push({ x, z, turn: r() * 6.28, size: 0.75 + r() * 0.6, k: h < 0.5 ? 4 : h < 0.75 ? 6 : 7 }); };
  for (let k = p; k < q; k++) { const h = town.house(k); if (h.kind === USE.shop || r() > 0.4) continue; const c = Math.cos(h.rot), s = Math.sin(h.rot), n = 1 + Math.floor(r() * 3), e = r() < 0.5 ? -1 : 1, long = r() < 0.5; for (let m = 0; m < n; m++) { const u = (r() - 0.5) * 2, lx = long ? u * h.hx : e * (h.hx + 0.95), lz = long ? e * (h.hz + 0.95) : u * h.hz; put(h.x + lx * c + lz * s, h.z - lx * s + lz * c); } }
  for (const l of town.landsIn(i, j)) if (l.k === 'green') for (let n = 0; n < 26; n++) { const x = x0 + r() * CHUNK, z = z0 + r() * CHUNK; if (town.has(l.p, x, z)) put(x, z); }
  return o;
}
/** boats on the rivers, most of them not far from the bank */
export function boats(town, i, j) {
  const o = [], x0 = town.X0 + i * CHUNK, z0 = town.Z0 + j * CHUNK, r = rng(i * 911 + j * 3571 + 8);
  if (town.bed(i, j)) for (let n = 0; n < 40 && o.length < 3; n++) { const x = x0 + r() * CHUNK, z = z0 + r() * CHUNK, turn = r() * 6.28; if (town.ground(x, z) > -2.6 || (n < 30 && town.region(x, z) < 0.03)) continue; const a = r() * 6.28; let bank = false; for (let d = 0; d < 6.28 && !bank; d += 0.785) bank = town.ground(x + Math.cos(d) * 13, z + Math.sin(d) * 13) > -1.4; if (!bank && a > 1.6) continue; if ([-4.4, 4.4].every(e => town.ground(x + Math.sin(turn) * e, z + Math.cos(turn) * e) < -1.4) && o.every(b => Math.hypot(b.x - x, b.z - z) > 14)) o.push({ x, z, turn, size: 0.85 + r() * 0.4 }); }
  return o;
}
const RED1 = 0xb8201c, WHITE = 0xe9e6de;
/** the shapes, a metre being a metre; long things lie along x */
export function kits() {
  const kerb = merge([put(box(1.01, 0.3, 0.16, 1, RED1), -0.5, 0.02, 0), put(box(1.01, 0.3, 0.16, 1, WHITE), 0.5, 0.02, 0)]), arm = e => [put(cyl(0.035, 0.05, 1.9, 6, 0x9aa0a4), 0, 7.95, e * 0.85, e * 1.35), put(box(0.24, 0.1, 0.62, 1, 0x6f767b), 0, 8.2, e * 1.95), put(box(0.18, 0.02, 0.48, 1, 0xf6f4e6), 0, 8.14, e * 1.95)], pole = [put(cyl(0.06, 0.11, 7.9, 8, 0xa7adb1), 0, 3.95, 0), put(cyl(0.15, 0.17, 0.5, 8, 0x7d8387), 0, 0.25, 0)];
  const bench = merge([put(box(1.7, 0.09, 0.46, 1, 0xc9c3b4), 0, 0.46, 0), put(box(1.7, 0.42, 0.08, 1, 0xc9c3b4), 0, 0.72, -0.2, -0.12), ...[-0.62, 0.62].map(x => put(box(0.14, 0.44, 0.42, 1, 0xa8a294), x, 0.21, 0))]);
  const H = new THREE.CylinderGeometry(0.85, 0.85, 8.4, 12, 14, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), p = H.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i) / 4.2, k = Math.max(0.05, 1 - Math.pow(Math.abs(t), 2.6)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.8 * (0.35 + 0.65 * k) + Math.pow(Math.abs(t), 3) * 0.75 + 0.35, p.getZ(i)); } H.computeVertexNormals();
  const sail = new THREE.PlaneGeometry(1.5, 1.7, 4, 3), q = sail.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, Math.sin((q.getX(i) + 0.75) * 2) * 0.16); sail.computeVertexNormals();
  const boat = merge([tint(H, 0x4a3524), put(box(1.3, 0.05, 6.2, 1, 0xb08a5a), 0, 0.12, 0), put(box(1.62, 0.07, 0.12, 1, 0x2f6a4a), 0, 0.33, 2.2), put(box(1.62, 0.07, 0.12, 1, 0x2f6a4a), 0, 0.33, -2.2), put(tint(new THREE.CylinderGeometry(0.82, 0.82, 2.7, 12, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 0xc9a466), 0, 0.3, 0.7), put(cyl(0.03, 0.045, 3.3, 6, 0x6b4d30), 0, 1.7, -1.6), put(tint(sail, 0xff2a2a), 0.78, 2.45, -1.6)]);
  return { kerb, strip: box(2.04, 0.12, 1.1, 1.4), lamp: merge([...pole, ...arm(-1)]), lamp2: merge([...pole, ...arm(-1), ...arm(1)]), bench, boat, bush4: bush(4), bush6: bush(6), bush7: bush(7, 1.3, 1.5) };
}
