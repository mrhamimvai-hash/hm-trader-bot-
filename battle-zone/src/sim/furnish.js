// What stands along the real streets of the district, and where: red and white kerbs, the green strip in the middle, lamps, benches, bushes, boats; and which houses are the famous old ones. The shapes are in view/furniture.js.
import { rng, clamp } from './rng.js'; import { CHUNK, USE } from './town.js';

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

const kept = new WeakMap(), middles = new WeakMap();
/** the furniture of one square of the district, kept for the next time */
export function furnish(town, i, j) { let m = kept.get(town); if (!m) kept.set(town, (m = new Map())); const k = i * 4096 + j; let v = m.get(k); if (!v) { if (m.size > 160) m.delete(m.keys().next().value); m.set(k, (v = place(town, i, j))); } return v; }
/** metres of a wide street (every second one) that have a green strip in the middle: long stretches between the crossings */
function middle(town, l) { let o = middles.get(l); if (o) return o; middles.set(l, (o = new Set())); if (l.w <= 9 || l.kind === 'rail' || l.rise > 0.6) return o; const other = e => e !== l && e.kind !== 'rail' && !joined(l, e), ok = (x, z) => { if (!inTown(town, x, z)) return false; const q = town.roadAt(x, z, other); return !q || q.d > q.line.w / 2 + 6; }; let run = []; const end = () => { if (run.length >= 9) run.forEach(n => o.add(n)); run = []; }; walk(l, 1, 2, (x, z, rx, rz, s) => { if (s > 7 && s < l.len - 7 && ok(x, z)) run.push(Math.round((s - 1) / 2)); else end(); }); end(); return o; }
/** is there a strip in the middle at this metre? then nobody drives over to the other side */
export const divided = (town, l, s) => l.w > 9 && middle(town, l).has(Math.round((s - 1) / 2));
const inTown = (town, x, z) => town.region(x, z) > 0.2 && town.crowd(x, z) > 0.06;
const stones = new WeakMap();
/** one monument in the middle of every upazila: the free place at a street that is nearest to where one arrives */
export function monuments(town) {
  if (stones.has(town)) return stones.get(town); const out = []; stones.set(town, out);
  for (const p of town.towns) { let best = null; for (let R = 14; R < 420 && !best; R += 5) for (let n = 0, N = Math.round(R * 1.2); n < N; n++) { const a = (n / N) * 6.283, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R; if (town.ground(x, z) < -0.02 || town.wall(x, z, 6) < 5.2) continue; const q = town.roadAt(x, z, () => true); if (!q || q.d < q.line.w / 2 + 4.2 || q.d > q.line.w / 2 + 13) continue; const [i, j] = town.chunkOf(x, z); let free = true; for (let b = -1; b <= 1 && free; b++) for (let c = -1; c <= 1 && free; c++) free = town.treesIn(i + b, j + c).every(t => (t.x - x) ** 2 + (t.z - z) ** 2 > 21); if (!free) continue; const l = q.line; let k = 0; while (k + 2 < l.at.length && l.at[k + 1] < q.s) k++; best = { x, z, rot: Math.atan2(l.pts[k * 2] + (l.pts[k * 2 + 2] - l.pts[k * 2]) * ((q.s - l.at[k]) / (l.at[k + 1] - l.at[k] || 1)) - x, l.pts[k * 2 + 1] + (l.pts[k * 2 + 3] - l.pts[k * 2 + 1]) * ((q.s - l.at[k]) / (l.at[k + 1] - l.at[k] || 1)) - z) }; break; } if (best) out.push(best); }
  return out;
}
function place(town, i, j) {
  const o = { sheet: [], monument: [], kerb: [], strip: [], young: [], lamp: [], bench: [], bush: [] }, x0 = town.X0 + i * CHUNK, z0 = town.Z0 + j * CHUNK, here = (x, z) => x >= x0 && x < x0 + CHUNK && z >= z0 && z < z0 + CHUNK, city = (x, z) => inTown(town, x, z), r = rng(i * 5381 + j * 7717 + 3), trees = town.treesIn(i, j), away = (x, z, d) => trees.every(t => (t.x - x) ** 2 + (t.z - z) ** 2 > d * d);
  for (const l of town.linesIn(i, j)) {
    if (l.w < 6 || l.kind === 'rail' || l.rise > 0.6) continue; const hw = l.w / 2, other = e => e !== l && e.kind !== 'rail' && !joined(l, e), clear = (x, z, m) => { const q = town.roadAt(x, z, other); return !q || q.d > q.line.w / 2 + m; }, side = l.id % 2 ? -1 : 1, mid = l.w > 9 && middle(town, l);
    walk(l, 1, 2, (x, z, rx, rz, s) => { if (!here(x, z) || !city(x, z)) return; const rot = Math.atan2(rx, rz); for (const e of [-1, 1]) { const X = x + rx * e * (hw + 0.12), Z = z + rz * e * (hw + 0.12); if (clear(X, Z, 1.2) && town.wall(X, Z, 1) > 0.2 && town.ground(X, Z) > -0.1) o.kerb.push({ x: X, z: Z, rot, line: l }); }
      if (mid && mid.has(Math.round((s - 1) / 2))) { o.strip.push({ x, z, rot }); for (const e of [-1, 1]) o.kerb.push({ x: x + rx * e * 0.62, z: z + rz * e * 0.62, rot, line: l }); const n = Math.round((s - 1) / 2); if (n % 17 === 4) o.lamp.push({ x, z, rot, two: true, mid: true }); else if (n % 4 === 0) o.young.push({ x, z, turn: s, size: 0.40 + (n % 5) * 0.025 }); else if (n % 2) o.bush.push({ x, z, turn: s * 3, size: 0.62, k: [6, 4, 7, 4][(n >> 1) % 4], mid: true }); } });
    if (!mid) walk(l, 29, 34, (x, z, rx, rz) => { const X = x + rx * side * (hw + 0.5), Z = z + rz * side * (hw + 0.5); if (here(X, Z) && city(x, z) && clear(X, Z, 0.6) && town.wall(X, Z, 1) > 0.25 && town.ground(X, Z) > -0.1 && away(X, Z, 0.9) && (town.roadAt(X, Z)?.d ?? 99) > hw + 0.3) o.lamp.push({ x: X, z: Z, rot: Math.atan2(rx * side, rz * side) }); });
  }
  o.monument = monuments(town).filter(q => here(q.x, q.z)); const stone = monuments(town).filter(q => Math.abs(q.x - x0 - CHUNK / 2) < CHUNK && Math.abs(q.z - z0 - CHUNK / 2) < CHUNK), apart = (x, z, d) => stone.every(q => Math.hypot(q.x - x, q.z - z) > d); o.lamp = o.lamp.filter(q => apart(q.x, q.z, 4.6));
  // billboards look along the street
  for (const l of town.linesIn(i, j)) { if (l.w < 6 || l.kind === 'rail' || l.rise > 0.6) continue; const e = l.id % 2 ? 1 : -1; let n = l.id; walk(l, 23, 46, (x, z, rx, rz) => { n++; const X = x + rx * e * (l.w / 2 + 3.7), Z = z + rz * e * (l.w / 2 + 3.7); if (!here(X, Z) || !city(X, Z) || !apart(X, Z, 9) || (o.sheet.length && Math.hypot(o.sheet[0].x - X, o.sheet[0].z - Z) < 90) || o.sheet.length > 1) return; for (const f of [-2.6, 0, 2.6]) { const a = X + rx * f, b = Z + rz * f; if (town.wall(a, b, 1) < 0.6 || town.ground(a, b) < -0.1 || !away(a, b, 2.2)) return; const q = town.roadAt(a, b, () => true); if (q && q.d < q.line.w / 2 + 0.6) return; } o.sheet.push({ x: X, z: Z, rot: Math.atan2(-rz, rx), k: n % 4 }); }); }
  for (const l of town.linesIn(i, j)) { if (l.w < 3.5 || l.kind === 'rail' || l.kind === 'track' || l.rise > 0.6) continue; const q = rng(l.id * 17 + 5); walk(l, 12, 17, (x, z, rx, rz) => { const e = q() < 0.5 ? -1 : 1, go = q() < 0.4, X = x + rx * e * (l.w / 2 + 2.1), Z = z + rz * e * (l.w / 2 + 2.1); if (!go || !here(X, Z) || !city(X, Z) || town.wall(X, Z, 3) < 1.6 || town.ground(X, Z) < -0.1 || !away(X, Z, 1.6) || !apart(X, Z, 5.4) || o.sheet.some(q => Math.hypot(q.x - X, q.z - Z) < 3.4)) return; const a = town.roadAt(X, Z, () => true); if (a && a.d < a.line.w / 2 + 0.9) return; o.bench.push({ x: X, z: Z, rot: Math.atan2(-rx * e, -rz * e) }); }); }
  // bushes and flowers at the walls of the houses and in the parks
  const [p, q] = town.housesIn(i, j), put = (x, z) => { if (!here(x, z) || town.ground(x, z) < -0.05 || !away(x, z, 1) || !apart(x, z, 4.6) || o.bush.length > 90) return; const w = town.wall(x, z, 2); if (w < 0.55) return; const a = town.roadAt(x, z, () => true); if (a && a.d < a.line.w / 2 + 1) return; const h = r(); o.bush.push({ x, z, turn: r() * 6.28, size: 0.75 + r() * 0.6, k: h < 0.5 ? 4 : h < 0.75 ? 6 : 7 }); };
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
