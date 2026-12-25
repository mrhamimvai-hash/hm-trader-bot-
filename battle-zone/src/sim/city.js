import { fitOut } from './rooms.js';
import { rng, clamp, smooth, noise2 } from './rng.js'; import { space } from './space.js'; import { buildHouse } from './world.js';
/** Mymensingh: 800 x 800 m; x = east, z = south, y = 0 is the water of the Brahmaputra */
export const HALF = 400, CELL = 4, LEVEL = 4.4, DECK = 5;
const N = (HALF * 2) / CELL, KEEP = 392;
const RIVER = [[-1100, -420], [-700, -330], [-430, -262], [-330, -225], [-230, -172], [-140, -128], [-50, -108], [40, -78], [112, -14], [160, 70], [212, 160], [290, 236], [430, 318], [700, 420], [1100, 520]];
const SHOALS = [[-300, -207], [246, 196]];
const PLACES = [
  { id: 'city', name: 'ময়মনসিংহ শহর', x: -70, z: -8, r: 92, tier: 3 }, { id: 'river', name: 'ব্রহ্মপুত্র নদ ও পার্ক', x: -196, z: -94, r: 32, tier: 1 }, { id: 'bridge', name: 'শম্ভুগঞ্জ ব্রিজ', x: 116, z: -14, r: 46, tier: 2 },
  { id: 'lodge', name: 'শশী লজ', x: -128, z: 26, r: 30, tier: 3 }, { id: 'station', name: 'রেলস্টেশন', x: -38, z: 84, r: 30, tier: 2 }, { id: 'bau', name: 'কৃষি বিশ্ববিদ্যালয়', x: 98, z: 150, r: 66, tier: 2 },
  { id: 'mukta', name: 'মুক্তাগাছা রাজবাড়ি', x: -300, z: 30, r: 52, tier: 3 }, { id: 'halua', name: 'হালুয়াঘাট, গারো পাহাড়', x: 60, z: -322, r: 62, tier: 2 }, { id: 'gouri', name: 'গৌরীপুর', x: 300, z: -66, r: 56, tier: 2 },
  { id: 'trishal', name: 'ত্রিশাল', x: -92, z: 216, r: 48, tier: 2 }, { id: 'bhaluka', name: 'ভালুকা', x: 6, z: 338, r: 60, tier: 3 }];
const BRIDGE = [[78, 3.4], [150, -31.4]], RAILBRIDGE = [[92, 24], [164, -10.8]];
const ROADS = [
  ['paved', [[-70, -56], [-66, 0], [-72, 47], [-78, 70], [-84, 130], [-92, 216], [-60, 280], [-10, 330], [0, 400], [0, 520]]],
  ['paved', [[-560, 30], [-400, 40], [-300, 72], [-210, 52], [-128, 52], [-72, 47], [10, 28], [54, 15], [66, 9.2], ...BRIDGE, [162, -37.2], [176, -44], [236, -60], [300, -46], [400, -70], [560, -80]]],
  ['dirt', [[162, -37.2], [166, -80], [160, -130], [120, -190], [84, -262], [60, -322]]],
  ['dirt', [[-72, 47], [-30, 52], [20, 70], [62, 112], [84, 152], [88, 198], [56, 262], [-10, 330]]],
  ['dirt', [[-300, 72], [-296, 150], [-210, 216], [-92, 216]]],
  ['dirt', [[-186, -76], [-150, -72], [-100, -62], [-70, -56], [-8, -44], [40, -20], [66, 9.2]]],
  ...[-36, -14, 18].map(z => ['street', [[z === 18 ? -94 : -140, z - (z === 18 ? 1 : 4)], [4, z + 4]]]), ...[-118, -94, -42, -18].map(x => ['street', [[x, -52], [x + (x === -118 ? 3 : 5), x === -118 ? -14 : 44]]]),
  ['rail', [[-190, 520], [-180, 400], [-176, 300], [-150, 180], [-90, 104], [-38, 84], [16, 60.7], ...RAILBRIDGE, [182, -17], [230, -24], [300, -24], [400, -32], [560, -40]]]];
export const WIDTH = { paved: 3.2, dirt: 2.7, street: 2, rail: 1.8 };

/** a smooth line through points, a point about every 4 m */
export function curve(p) {
  if (p.length === 2) { const [a, b] = p, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); }
  const out = []; for (let i = 0; i < p.length - 1; i++) {
    const b = p[i], d = p[i + 1], a = p[i - 1] || b, e = p[i + 2] || d, L = Math.hypot(d[0] - b[0], d[1] - b[1]), n = Math.max(1, Math.round(L / 4)), k = [0, 1].map(j => [((d[j] - a[j]) / (Math.hypot(d[0] - a[0], d[1] - a[1]) || 1)) * L, ((e[j] - b[j]) / (Math.hypot(e[0] - b[0], e[1] - b[1]) || 1)) * L]);
    for (let q = 0; q < n; q++) { const t = q / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(j => (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * k[j][0] + (3 * t2 - 2 * t3) * d[j] + (t3 - t2) * k[j][1])); }
  } out.push(p.at(-1)); return out;
}
/** distance to lines, kept in a grid so that asking is cheap; val: something known along the line (its height) */
export class Near {
  constructor(half, cell, reach) { this.half = half; this.cell = cell; this.n = Math.round((half * 2) / cell) + 1; this.reach = reach; this.d = new Float32Array(this.n ** 2).fill(reach); this.v = null; }
  stamp(pts, less = 0, val) {
    const { half, cell, n, reach, d } = this, R = reach + less; if (val) this.v ||= new Float32Array(n * n);
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, L = dx * dx + dz * dz || 1, f = v => clamp(Math.floor((v + half) / cell), 0, n - 1);
      for (let q = f(Math.min(az, az + dz) - R); q <= f(Math.max(az, az + dz) + R) + 1 && q < n; q++) for (let p = f(Math.min(ax, ax + dx) - R); p <= f(Math.max(ax, ax + dx) + R) + 1 && p < n; p++) { const x = p * cell - half - ax, z = q * cell - half - az, t = clamp((x * dx + z * dz) / L, 0, 1), e = Math.hypot(x - dx * t, z - dz * t) - less, k = q * n + p; if (e < d[k]) { d[k] = e; if (val) this.v[k] = val[i] + (val[i + 1] - val[i]) * t; } } }
    return this;
  }
  at(x, z) { const { n, d } = this, u = clamp((x + this.half) / this.cell, 0, n - 1.001), v = clamp((z + this.half) / this.cell, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + n] * (1 - a) + d[k + n + 1] * a) * b; }
}
const corners = (h, g = 0) => { const c = Math.cos(h.rot), s = Math.sin(h.rot); return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => { const x = a * (h.hx + g), z = b * (h.hz + g); return [h.x + x * c + z * s, h.z - x * s + z * c]; }); };
/** do two turned rectangles come closer than gap */
export function clash(a, b, gap = 0) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.hx, a.hz) + Math.hypot(b.hx, b.hz) + gap) return false; const A = corners(a, gap / 2), B = corners(b, gap / 2);
  for (const r of [a.rot, b.rot]) for (const q of [0, Math.PI / 2]) { const x = Math.cos(r + q), z = -Math.sin(r + q), f = P => { const l = P.map(p => p[0] * x + p[1] * z); return [Math.min(...l), Math.max(...l)]; }, [a0, a1] = f(A), [b0, b1] = f(B); if (a1 < b0 || b1 < a0) return false; }
  return true;
}

export function createCity() {
  const rnd = rng(2207), nz = noise2(41), w = { kind: 'city', seed: 'city', places: PLACES.map(p => ({ ...p, spots: [] })), houses: [], obstacles: [], lootSpots: [], roads: [], lines: ROADS.map(([kind, p]) => ({ kind, pts: curve(p) })), ponds: [], extra: [], parking: [] };
  const P = Object.fromEntries(w.places.map(p => [p.id, p])); w.field = { x: 130, z: 126, y: 0 };
  w.keep = (p, m = 0) => { const k = KEEP - m, x = clamp(p.x, -k, k), z = clamp(p.z, -k, k); if (x === p.x && z === p.z) return false; p.x = x; p.z = z; return true; }; w.inside = (x, z, m = 0) => Math.max(Math.abs(x), Math.abs(z)) <= KEEP - m;
  w.rules = { zones: [{ r: 260, wait: 75, shrink: 55, dps: 1.5 }, { r: 140, wait: 50, shrink: 45, dps: 3 }, { r: 75, wait: 40, shrink: 35, dps: 5 }, { r: 35, wait: 28, shrink: 25, dps: 8 }, { r: 12, wait: 20, shrink: 20, dps: 11 }, { r: 0.5, wait: 12, shrink: 20, dps: 16 }], r0: 575, shift: 170, open: 30, cars: 4, air: { from: -470, to: 520, auto: 400, off: 110, speed: 40, reach: 380 } };
  const vec = ([a, b]) => [{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }]; w.bridge = vec(BRIDGE); w.railbridge = vec(RAILBRIDGE);

  // ---- distances: the river (also outside the map, for the view), the edges of roads, the rails
  const riv = new Near(960, 8, 90).stamp(curve(RIVER)), edge = new Near(HALF, 2, 26), rails = new Near(HALF, 2, 26); for (const l of w.lines) l.kind === 'rail' ? rails.stamp(l.pts) : edge.stamp(l.pts, WIDTH[l.kind]);
  const wide = (x, z) => 18 + 7 * nz(x * 0.012, z * 0.012, 2); w.riverDist = (x, z) => riv.at(x, z) - wide(x, z); w.roadDist = (x, z) => edge.at(x, z) + 3; w.railDist = (x, z) => rails.at(x, z);

  // ---- the lie of the land
  const plain = (x, z) => { const north = smooth(-205, -330, z), n = nz(x / 90 + 5, z / 90); return 2.6 + n * 2.6 + nz(x / 20, z / 20, 2) * 0.5 + north * (5 + 34 * Math.pow(nz(x / 62 + 40, z / 62 + 3), 1.7) + nz(x / 17, z / 17, 2) * 3) + smooth(0.62, 0.9, n) * 5; };
  const flats = [[-68, 18, 88, 87, 24, LEVEL], [P.mukta.x, 32, 56, 46, 20], [98, 146, 62, 52, 16], [130, 126, 30, 26, 10], [44, 334, 52, 36, 20], [-148, 334, 32, 26, 14], [-196, -94, 36, 14, 12], [P.trishal.x, P.trishal.z, 46, 46, 18], [P.gouri.x, P.gouri.z, 54, 44, 18]].map(([x, z, hx, hz, f, y]) => ({ x, z, hx, hz, f, y: y ?? clamp(plain(x, z), 3.2, 4.6) }));
  const HAMLETS = [[-230, -40], [186, -232], [-330, -110], [252, 52], [340, 132], [-262, 252], [186, 326], [-6, -186], [-176, -262], [330, -236]]; for (const [x, z] of HAMLETS) flats.push({ x, z, hx: 14, hz: 14, f: 16, y: Math.max(3, plain(x, z)) });
  const wet = (x, z, y) => { const d = w.riverDist(x, z); if (d > 13) return y; let bed = -3.7; for (const [a, b] of SHOALS) bed += 3.45 * smooth(38, 20, Math.hypot(x - a, z - b) * (0.8 + 0.4 * nz(x / 14, z / 14, 3))); bed += Math.max(0, nz(x / 15 + 9, z / 15, 3) - 0.55) * (bed > -1.5 ? 6 : 1.5); return bed + (Math.max(y, 1.2) - bed) * smooth(-6, 12, d); };
  const land = (x, z) => { let y = plain(x, z); for (const f of flats) { const d = Math.hypot(Math.max(0, Math.abs(x - f.x) - f.hx), Math.max(0, Math.abs(z - f.z) - f.hz)); if (d < f.f) y += (f.y - y) * smooth(f.f, 0, d); } return y; };
  w.far = (x, z) => wet(x, z, land(x, z));
  const H = new Float32Array((N + 1) ** 2), hAt = (x, z) => { const u = clamp((x + HALF) / CELL, 0, N - 1e-6), v = clamp((z + HALF) / CELL, 0, N - 1e-6), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (N + 1) + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N + 1] * (1 - a) + H[k + N + 2] * a) * b; };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = w.far(i * CELL - HALF, j * CELL - HALF);
  // roads and rails lie smoothly on it, and climb to the bridges
  const on = ([a, b], [x, z]) => { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), t = ((x - a.x) * dx + (z - a.z) * dz) / L; return Math.abs(((x - a.x) * dz - (z - a.z) * dx) / L) > 6 ? 99 : t < 0 ? -t : t > L ? t - L : 0; };
  for (const l of w.lines) {
    const raw = l.pts.map(p => hAt(...p)), br = l.kind === 'rail' ? w.railbridge : w.bridge, prof = raw.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 5); k <= Math.min(raw.length - 1, i + 5); k++) { s += raw[k]; n++; } const d = on(br, l.pts[i]), y = Math.max(s / n, 1.8); return d > 60 ? y : y + (DECK - y) * smooth(52, 5, d); });
    const flat = WIDTH[l.kind] + 3.2, f = new Near(HALF, CELL, 16).stamp(l.pts, 0, prof); for (let k = 0; k < H.length; k++) if (f.d[k] < 15) { const x = (k % (N + 1)) * CELL - HALF, z = Math.floor(k / (N + 1)) * CELL - HALF, rd = w.riverDist(x, z); if (rd > 3) H[k] += (f.v[k] - H[k]) * smooth(15, flat, f.d[k]) * smooth(3, 9, rd); }
    l.prof = prof;
  }

  // ---- houses
  const keepOut = [{ x: P.mukta.x, z: 32, hx: 37, hz: 28, rot: 0 }, { x: -128, z: 21, hx: 24, hz: 21, rot: 0 }, { x: -38, z: 84, hx: 34, hz: 17, rot: 0.41 }, { x: 130, z: 128, hx: 27, hz: 21, rot: 0 }, { x: -196, z: -94, hx: 34, hz: 13, rot: 0 }, { x: -148, z: 334, hx: 27, hz: 21, rot: 0 }];
  const ok = (h, gap = 0.4, side = 1.2) => { const cs = corners(h), all = [...cs, [h.x, h.z], ...cs.map((c, i) => [(c[0] + cs[(i + 1) % 4][0]) / 2, (c[1] + cs[(i + 1) % 4][1]) / 2])]; return all.every(([x, z]) => w.inside(x, z, 6) && w.riverDist(x, z) > 15 && edge.at(x, z) > side && rails.at(x, z) > 5) && !w.houses.some(o => clash(h, { ...o, hx: o.hx + (o.pad || 0) }, gap)) && !keepOut.some(o => clash(h, o)); };
  const house = h => { h.tint ??= rnd(); w.houses.push(h); return h; };
  const X = (h, lx, lz) => ({ x: h.x + lx * Math.cos(h.rot) + lz * Math.sin(h.rot), z: h.z - lx * Math.sin(h.rot) + lz * Math.cos(h.rot) });
  const D = (at = 0, wd = 0.85) => ({ side: 'f', at, w: wd, door: 1 }), W = (side, at, wd = 0.7) => ({ side, at, w: wd });
  // the great houses
  { const { x, z } = P.lodge, cream = { style: 'palace', tint: 0.1, wallH: 4.6 };
    house({ x, z: z - 13, rot: 0, hx: 14, hz: 5, name: 'শশী লজ', ...cream, open: [D(0, 1.3), D(-8, 0.9), D(8, 0.9), W('f', -11.5), W('f', -4.5), W('f', 4.5), W('f', 11.5), ...[-9, -3, 3, 9].map(a => W('b', a)), W('l', 0), W('r', 0)], inner: [-5, 5] });
    for (const q of [-1, 1]) house({ x: x + q * 17.6, z: z - 4.5, rot: -q * Math.PI / 2, hx: 8, hz: 3, ...cream, open: [D(q * 3, 0.9), W('f', -q * 3.5), W('b', -4), W('b', 4), W('l', 0), W('r', 0)] }); }
  { const { x } = P.mukta, z = 34, red = { style: 'palace', tint: 0.8, wallH: 4.2 };
    house({ x, z: z - 20, rot: 0, hx: 19, hz: 5, name: 'মুক্তাগাছা রাজবাড়ি', floors: 2, ...red, open: [D(0, 1.4), D(-12, 0.9), D(12, 0.9), ...[-16, -8, -4, 4, 8, 16].map(a => W('f', a)), ...[-14, -7, 0, 7, 14].map(a => W('b', a)), W('l', 0), W('r', 0)], inner: [-7, 7] });
    for (const q of [-1, 1]) house({ x: x + q * 24, z: z - 3, rot: -q * Math.PI / 2, hx: 11, hz: 4.2, ...red, open: [D(-6, 0.9), D(5, 0.9), W('f', -1), W('f', 9), W('b', -7), W('b', 0), W('b', 7), W('l', 0), W('r', 0)], inner: [0] }); }
  const hall = (x, z, hx, hz, rot, tint, floors, name) => { const o = []; for (let a = -hx + 3; a < hx - 2; a += 4.2) { o.push(W('f', a, 0.8), W('b', a, 0.8)); } const doors = [-hx * 0.55, hx * 0.55]; return house({ x, z, hx, hz, rot, tint, floors, name, style: 'hall', wallH: 3.4, open: [...o.filter(q => q.side === 'b' || doors.every(d => Math.abs(d - q.at) > 2)), ...doors.map(d => D(d, 1)), W('l', 0), W('r', 0)], inner: [0] }); };
  hall(48, 124, 15, 5, 0.1, 0.1, 2, 'কৃষি অনুষদ'); hall(62, 160, 13, 4.6, Math.PI / 2 + 0.1, 0.8, 2, 'ছাত্র হল'); hall(126, 172, 15, 4.6, Math.PI - 0.1, 0.15, 2, 'গ্রন্থাগার'); hall(60, 186, 11, 4.4, Math.PI + 0.1, 0.7, 1); hall(128, 194, 11, 4, Math.PI, 0.3, 1, 'বীজ গবেষণাগার');
  const plant = (x, z, hx, hz, rot, name) => house({ x, z, hx, hz, rot, style: 'factory', wallH: 6.6, tint: rnd(), name, open: [D(-hx * 0.5, 2.1), D(hx * 0.5, 2.1), { side: 'b', at: 0, w: 1.2, door: 1 }, { side: 'l', at: 0, w: 1.2, door: 1 }, ...[-0.8, 0, 0.8].map(k => W('f', k * hx, 1.1)), ...[-0.6, 0.6].map(k => W('b', k * hx, 1.1)), W('r', 0, 1.1)] }); plant(42, 322, 18, 8.5, 0, 'ভালুকা টেক্সটাইল'); plant(48, 354, 15, 6.5, Math.PI, 'কারখানা ২');
  { const a = 0.41; const c = { x: -38, z: 84, rot: a }, q = X(c, -2, -13); house({ x: q.x, z: q.z, rot: a, hx: 12, hz: 3.2, style: 'station', wallH: 4, tint: 0.5, name: 'ময়মনসিংহ জংশন', open: [D(0, 1.4), D(-8, 0.9), D(8, 0.9), W('f', -4.5), W('f', 4.5), { side: 'b', at: 0, w: 1.3, door: 1 }, W('b', -7), W('b', 7), W('l', 0), W('r', 0)], inner: [-4, 4] }); }
  // streets of shops: houses in rows, their doors to the street
  let shops = 0; const along = (pts, hw, range) => {
    for (const side of [1, -1]) { let i = 0, hold = 0; const L = [0]; for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      for (let s = 3; s < L.at(-1) - 3 && shops < 74;) { while (L[i + 1] < s) i++; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = L[i + 1] - L[i], t = (s - L[i]) / l, ux = (bx - ax) / l, uz = (bz - az) / l, hx = 3.9 + rnd() * 1.5, hz = 3.4, steps = hold <= 0 && rnd() < 0.5, d = hw + 1.6 + hz, h = { x: ax + (bx - ax) * t - uz * side * d, z: az + (bz - az) * t + ux * side * d, rot: Math.atan2(uz * side, -ux * side), hx, hz, style: 'shop', wallH: 3.1, floors: steps ? 2 : [1, 2, 2, 3, 3, 4, 5][(rnd() * 7) | 0], pad: steps ? 1.5 : 0 };
        if (range(h.x, h.z) && ok({ ...h, hx: hx + h.pad }, 0.25, 0.9)) { const wd = rnd() < 0.5 ? 1.5 : 1.1, at = rnd() < 0.5 ? -hx * 0.25 : hx * 0.25; h.open = [D(at, wd), W('f', at > 0 ? -hx * 0.55 : hx * 0.55, 0.8), W('b', 0), ...(steps ? [] : [W('r', 0)])]; h.ladder = steps; if (steps) hold = 2; else hold--; house(h); shops++; s += hx * 2 + h.pad * 2 + 0.3 + (rnd() < 0.16 ? 3.5 : rnd() * 0.5); } else s += 1.4; } } };
  const town = (x, z) => x > -146 && x < 18 && z > -62 && z < 66; w.lines.filter(l => l.kind === 'street').forEach(l => along(l.pts, 2, town)); along(w.lines[0].pts, 3.2, town); along(w.lines[1].pts, 3.2, town); along(w.lines[5].pts, 2.7, town);
  // villages
  const scatter = (x, z, n, rad, brick, gap) => { let k = 0; for (let i = 0; i < 900 && k < n; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * rad, b = rnd() < brick, h = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, rot: ((rnd() * 8) | 0) * 0.785 + rnd.range(-0.1, 0.1), style: b ? 'brick' : 'tin', hx: b ? 4.6 : 3.9, hz: b ? 3.6 : 3 }; if (ok({ ...h, hx: h.hx + 0.6, hz: h.hz + 1.7 }, gap, 1)) { house(h); k++; } } };
  scatter(P.trishal.x, P.trishal.z, 15, 44, 0.45, 2.4); scatter(P.gouri.x, P.gouri.z, 16, 50, 0.12, 2.4); scatter(P.mukta.x, 44, 9, 62, 0.35, 3); scatter(P.halua.x, P.halua.z, 9, 52, 0, 13); scatter(20, 340, 9, 58, 0.5, 2.6); scatter(98, 160, 3, 52, 0.7, 3); HAMLETS.forEach(([x, z]) => scatter(x, z, 3, 19, 0.1, 2.5));
  // level ground under every house
  w.houses.forEach((h, i) => { h.y = w.houses.slice(0, i).find(o => Math.hypot(o.x - h.x, o.z - h.z) < o.R + Math.hypot(h.hx, h.hz) + 5.8)?.y ?? hAt(h.x, h.z); h.R = Math.hypot(h.hx, h.hz) + 5.8; });
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, k = j * (N + 1) + i; let best = null, bd = 1e9; for (const h of w.houses) { const d = Math.hypot(x - h.x, z - h.z) - h.R; if (d < bd) { bd = d; best = h; } } if (best && bd < 9) { const dx = x - best.x, dz = z - best.z, c = Math.cos(best.rot), s = Math.sin(best.rot), q = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - best.hx), Math.max(0, Math.abs(dx * s + dz * c) - best.hz)); H[k] += (best.y - H[k]) * smooth(14, 6, q); } }
  space(w, { half: HALF, cell: CELL, H }); w.field.y = w.height(w.field.x, w.field.z);
  furnish(w, P, { rnd, nz, edge, rails, X, HAMLETS, corners }); fitOut(w); return w.seal();
}

const T = 0.14, FLOOR = 3.1;
/** a house with rooms on the ground floor: walls with doors and windows, closed floors above, a roof, perhaps stairs up to it */
function buildBlock(w, h) {
  const c = Math.cos(h.rot), s = Math.sin(h.rot), { hx, hz } = h, F = h.floors || 1, WH = h.wallH; h.at = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c });
  const put = (lx, lz, ax, az, y0, y1, kind = 'wall') => w.add({ type: 'box', ...h.at(lx, lz), hx: ax, hz: az, y0: h.y + y0, y1: h.y + y1, rot: h.rot, kind, style: h.style, house: h });
  const wall = (side, len, bar) => { const list = h.open.filter(o => o.side === side).sort((a, b) => a.at - b.at); let from = -len; for (const o of list) { bar(from, o.at - o.w, -0.7, WH); if (o.door) bar(o.at - o.w, o.at + o.w, h.style === 'factory' ? 3.6 : 2.3, WH); else { bar(o.at - o.w, o.at + o.w, -0.7, 1); bar(o.at - o.w, o.at + o.w, h.style === 'factory' ? 3 : 2.15, WH); } from = o.at + o.w; } bar(from, len, -0.7, WH); };
  wall('f', hx, (a, b, y0, y1) => b > a && put((a + b) / 2, hz - T, (b - a) / 2, T, y0, y1)); wall('b', hx, (a, b, y0, y1) => b > a && put((a + b) / 2, -hz + T, (b - a) / 2, T, y0, y1));
  wall('l', hz - 2 * T, (a, b, y0, y1) => b > a && put(-hx + T, (a + b) / 2, T, (b - a) / 2, y0, y1)); wall('r', hz - 2 * T, (a, b, y0, y1) => b > a && put(hx - T, (a + b) / 2, T, (b - a) / 2, y0, y1));
  for (const x of h.inner || []) { const l = hz - 2 * T, g = 0.75, q = -l * 0.35; put(x, (-l + q - g) / 2, T, (q - g + l) / 2, -0.7, WH); put(x, (q + g + l) / 2, T, (l - q - g) / 2, -0.7, WH); put(x, q, T, g, 2.3, WH); }
  h.windows = h.open.filter(o => !o.door).map(o => { const [lx, lz, nx, nz] = { f: [o.at, hz - T, 0, 1], b: [o.at, -hz + T, 0, -1], l: [-hx + T, o.at, -1, 0], r: [hx - T, o.at, 1, 0] }[o.side]; return { ...h.at(lx, lz), y: h.y + 1, nx: nx * c + nz * s, nz: -nx * s + nz * c, w: o.w }; });
  put(0, 0, hx + 0.12, hz + 0.12, WH, WH + 0.18, 'roof'); h.top = WH + 0.18; if (F > 1) { h.top = WH + 0.18 + (F - 1) * FLOOR; put(0, 0, hx, hz, WH + 0.18, h.top, 'upper'); }
  const Y = h.top, R = 0.85; if (h.style === 'factory') return door();
  put(0, hz - 0.1, hx, 0.1, Y, Y + R, 'parapet'); put(0, -hz + 0.1, hx, 0.1, Y, Y + R, 'parapet'); put(-hx + 0.1, 0, 0.1, hz - 0.2, Y, Y + R, 'parapet'); if (h.ladder) put(hx - 0.1, 0.55, 0.1, hz - 0.75, Y, Y + R, 'parapet'); else put(hx - 0.1, 0, 0.1, hz - 0.2, Y, Y + R, 'parapet');
  if (h.ladder) { const n = Math.ceil(Y / 0.41), run = (hz * 2 - 1.1) / n, x = hx + 0.64; for (let i = 0; i < n; i++) put(x, hz - run * (i + 0.5), 0.64, run / 2, -0.7, ((i + 1) / n) * Y, 'stair'); put(x, -hz + 0.55, 0.64, 0.55, -0.7, Y, 'stair'); h.steps = [h.at(x, hz + 1), h.at(x, -hz + 0.6), h.at(hx - 1, -hz + 0.65)]; }
  return door();
  function door() { const o = h.open.filter(q => q.side === 'f' && q.door).sort((a, b) => Math.abs(a.at) - Math.abs(b.at))[0], q = h.at(o.at, hz + 1.3); h.door = { ...q, lx: o.at }; }
}

function furnish(w, P, { rnd, nz, edge, rails, X, HAMLETS }) {
  for (const h of w.houses) (h.open ? buildBlock : buildHouse)(w, h);
  const box = (x, z, hx, hz, h, rot, kind, extra = {}) => { const y = w.height(x, z); return w.add({ type: 'box', x, z, hx, hz, y0: y - 0.8, y1: y + h, rot, kind, ...extra }); }, cyl = (x, z, r, h, kind, extra = {}) => { const y = w.height(x, z); return w.add({ type: 'cyl', x, z, r, y0: y - 1, y1: y + h, kind, ...extra }); };
  const free = (x, z, r) => { const p = { x, y: w.height(x, z), z }; w.collide(p, r, 1.5); return p.x === x && p.z === z; }, off = (x, z, d) => w.houses.every(h => { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = x - h.x, dz = z - h.z; return Math.abs(dx * c - dz * s) > h.hx + d || Math.abs(dx * s + dz * c) > h.hz + d; });
  const fence = (pts, h, style, th = 0.14) => { for (const [a, b] of pts) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 7); for (let i = 0; i < n; i++) { const x = a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, z = a[1] + ((b[1] - a[1]) * (i + 0.5)) / n; if (free(x, z, 0.3)) box(x, z, L / n / 2, th, h, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), 'fence', { style }); } } };
  // ---- bridges
  const deck = ([a, b], half, kind) => { const L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, rot = Math.atan2(-uz, ux), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = DECK; w.add({ type: 'box', x, z, hx: L / 2 + 4, hz: half, y0: y - 0.9, y1: y, rot, kind: 'deck', style: kind });
    for (const q of [-1, 1]) w.add({ type: 'box', x: x - uz * q * (half - 0.2), z: z + ux * q * (half - 0.2), hx: L / 2 + 4, hz: 0.16, y0: y, y1: y + (kind === 'rail' ? 1.25 : 0.95), rot, kind: 'rail', style: kind }); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { const t = L * (0.2 + i * 0.2), r = half * 0.62; w.add({ type: 'cyl', x: a.x + ux * t - uz * q * r, z: a.z + uz * t + ux * q * r, r: 0.75, y0: -9, y1: y - 0.9, kind: 'pier', style: kind }); } };
  deck(w.bridge, 5, 'road'); deck(w.railbridge, 2.9, 'rail');
  // ---- station: platforms, roofs on posts, a standing train
  { const c = { x: -38, z: 84, rot: 0.41 }; for (const [lz, hz, hx] of [[-5.4, 2.5, 26], [6.6, 1.9, 22]]) { const q = X(c, 0, lz); box(q.x, q.z, hx, hz, 0.42, c.rot, 'platform'); for (let lx = -hx + 3; lx <= hx - 3; lx += 6.4) { const p = X(c, lx, lz); cyl(p.x, p.z, 0.13, 4.2, 'post'); } const y = w.height(q.x, q.z); w.add({ type: 'box', ...q, hx, hz: hz + 0.6, y0: y + 4.2, y1: y + 4.36, rot: c.rot, kind: 'canopy' }); }
    for (let i = 0; i < 3; i++) { const q = X(c, -19 + i * 13.4, 0.9); box(q.x, q.z, 6.4, 1.45, 3.7, c.rot, 'train', { n: i }); } }
  // ---- grounds of the great houses
  { const { x, z } = P.lodge; fence([[[x - 23, z - 24], [x + 23, z - 24]], [[x - 23, z - 24], [x - 23, z + 13]], [[x + 23, z - 24], [x + 23, z + 13]], [[x - 23, z + 13], [x - 4, z + 13]], [[x + 4, z + 13], [x + 23, z + 13]]], 1.5, 'cream'); cyl(x, z + 2, 3, 0.75, 'basin'); for (const q of [-1, 1]) for (const a of [3.4, 6.2]) cyl(x + q * a, z - 7.4, 0.32, 4.6, 'column', { style: 'cream' }); for (const q of [-1, 1]) cyl(x + q * 4, z + 13, 0.45, 2.7, 'column', { style: 'cream' }); w.extra.push({ kind: 'path', a: [x, z + 14], b: [x, z - 7] }); }
  { const { x } = P.mukta, z = 34; for (const q of [-1, 1]) for (const a of [3, 6, 9]) cyl(x + q * a, z - 14.2, 0.36, 4.2, 'column', { style: 'red' }); fence([[[x - 34, z - 28], [x + 34, z - 28]], [[x - 34, z - 28], [x - 34, z - 4]], [[x - 34, z + 4], [x - 34, z + 23]], [[x + 34, z - 28], [x + 34, z + 2]], [[x + 34, z + 10], [x + 34, z + 23]], [[x - 34, z + 23], [x - 6, z + 23]], [[x + 6, z + 23], [x + 22, z + 23]]], 1.7, 'red'); box(x, z, 7, 5.5, 0.4, 0, 'basin'); for (const q of [-1, 1]) cyl(x + q * 5, z + 23, 0.6, 3.6, 'column', { style: 'red' }); }
  // ---- university field, factory yard, crocodile farm, park
  { const f = w.field; for (const q of [-1, 1]) for (const a of [-1.8, 1.8]) cyl(f.x + q * 25.5, f.z + a - 4, 0.07, 2.4, 'goal'); w.extra.push({ kind: 'pitch', x: f.x, z: f.z - 4, hx: 25.5, hz: 15 }); }
  { for (const [x, z] of [[24, 340], [34, 339], [60, 338], [68, 341]]) if (free(x, z, 3.5)) box(x, z, 3, 1.25, 2.5, x * 0.07, 'container', { tint: (x * 7) % 1 || 0.4 }); for (const h of w.houses) if (h.style === 'factory') for (let i = -2; i <= 2; i++) for (const q of [-1, 1]) { const p = h.at((i * h.hx) / 2.8 + 0.6, q * h.hz * 0.38); if (free(p.x, p.z, 1.3)) { const n = (i + 2 + (q > 0 ? 1 : 0)) % 3; box(p.x, p.z, ...[[1.06, 0.38, 1.45], [0.63, 0.37, 1.7], [0.8, 0.38, 0.66]][n], h.rot, 'machine', { n, house: h }); } } }
  { const x = -148, z = 334; fence([[[x - 26, z - 20], [x + 26, z - 20]], [[x - 26, z + 20], [x + 26, z + 20]], [[x - 26, z - 20], [x - 26, z + 20]], [[x + 26, z - 20], [x + 26, z - 3]], [[x + 26, z + 3], [x + 26, z + 20]]], 1.35, 'cream'); for (const [a, b, r] of [[-13, -9, 6.5], [12, -9, 7], [-12, 9, 7], [13, 9, 6]]) w.ponds.push({ x: x + a, z: z + b, r, croc: 1 }); }
  { const x = -196, z = -94; w.extra.push({ kind: 'wheel', x: x - 14, z, y: w.height(x - 14, z) }); for (const q of [-1, 1]) cyl(x - 14 + q * 3.2, z, 0.22, 7, 'post'); cyl(x + 12, z, 2.6, 0.6, 'basin'); for (let i = 0; i < 7; i++) { const a = x - 26 + i * 8.6; if (free(a, z - 9, 1)) box(a, z - 9, 0.9, 0.28, 0.48, 0, 'bench'); } }
  for (const [x, z, r] of [[272, -100, 9], [336, -20, 7], [-140, 196, 8], [-246, 6, 7], [-10, 252, 8], [212, -172, 9], [96, 262, 7], [-228, 120, 9]]) if (off(x, z, r + 1) && edge.at(x, z) > r + 2) w.ponds.push({ x, z, r }); const dry = (x, z, d) => w.ponds.every(p => Math.hypot(p.x - x, p.z - z) > p.r + d);
  for (const p of w.ponds) { p.y = w.height(p.x, p.z); for (let k = 0; k < w.heights.length; k++) { const x = (k % (N + 1)) * CELL - HALF, z = Math.floor(k / (N + 1)) * CELL - HALF, d = Math.hypot(x - p.x, z - p.z); if (d < p.r) w.heights[k] = Math.min(w.heights[k], p.y - 1.1 * smooth(p.r, p.r - 3.6, d)); } }
  // ---- street life
  const doors = (x, z, d) => w.houses.every(h => !h.door || (Math.hypot(h.door.x - x, h.door.z - z) > d && !(h.steps && Math.hypot(h.steps[0].x - x, h.steps[0].z - z) < 1.7)));
  for (const l of w.lines) if (l.kind !== 'rail' && l.kind !== 'dirt') { let s = 0; for (let i = 1; i < l.pts.length - 1; i++) { const [x, z] = l.pts[i], [ax, az] = l.pts[i - 1]; s += Math.hypot(x - ax, z - az); if (s < 27) continue; const L = Math.hypot(x - ax, z - az), nx = -(z - az) / L, nzz = (x - ax) / L, d = WIDTH[l.kind] + 0.75, px = x + nx * d, pz = z + nzz * d; if (!w.inside(px, pz, 4) || edge.at(px, pz) < 0.5 || rails.at(px, pz) < 3 || w.riverDist(px, pz) < 14 || !doors(px, pz, 1.8) || !free(px, pz, 0.35)) continue; s = 0; cyl(px, pz, 0.13, 7.4, 'pole', { turn: Math.atan2(nx, nzz), line: w.lines.indexOf(l) }); } }
  const parked = (x, z, rot, kind) => { const d = kind === 'cng' ? [0.65, 1.3, 1.7] : [0.55, 1.15, 1.05]; if (w.inside(x, z, 6) && edge.at(x, z) > 0.25 && doors(x, z, 2.6) && free(x, z, 1.2)) box(x, z, d[0], d[1], d[2], rot, kind); };
  for (const l of w.lines) if (l.kind !== 'rail') for (let i = 6; i < l.pts.length - 4; i += 9 + ((rnd() * 12) | 0)) { const [x, z] = l.pts[i], [ax, az] = l.pts[i - 1], L = Math.hypot(x - ax, z - az), q = rnd() < 0.5 ? 1 : -1, d = WIDTH[l.kind] + 0.45; if (Math.hypot(x - P.city.x, z - P.city.z) < 110 || rnd() < 0.3) parked(x - ((z - az) / L) * q * d, z + ((x - ax) / L) * q * d, Math.atan2(-(x - ax), -(z - az)) + (q > 0 ? 0 : Math.PI), rnd() < 0.55 ? 'cng' : 'rickshaw'); }
  const crate = (x, z, rot, s = 0.6) => box(x, z, s, s, s * 2, rot, 'crate');
  for (const h of w.houses) { const k = rnd(); if (k < 0.62 && h.style !== 'palace') { const q = h.at((h.hx + (h.ladder ? 2.2 : 0.95)) * (rnd() < 0.5 ? 1 : -1), rnd.range(-1, 2)); if (free(q.x, q.z, 0.75) && edge.at(q.x, q.z) > 0.9 && doors(q.x, q.z, 1.6)) crate(q.x, q.z, h.rot, rnd.range(0.45, 0.62)); }
    if (h.style === 'shop') { const q = h.at(h.door.lx > 0 ? -h.hx * 0.45 : h.hx * 0.45, -0.3); box(q.x, q.z, 0.8, 0.38, 0.64, h.rot, 'counter', { house: h }); } }
  for (const [id, n, r] of [['trishal', 9, 40], ['gouri', 12, 48], ['mukta', 9, 58], ['halua', 8, 48], ['bhaluka', 10, 52], ['bau', 10, 58], ['city', 10, 80], ['station', 6, 24]]) for (let i = 0, k = 0; i < 200 && k < n; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, x = P[id].x + Math.cos(a) * d, z = P[id].z + Math.sin(a) * d; if (!w.inside(x, z, 8) || w.riverDist(x, z) < 13 || edge.at(x, z) < 1.8 || rails.at(x, z) < 5 || !off(x, z, 2.6) || !free(x, z, 2.2) || !dry(x, z, 2) || Math.hypot(x - w.field.x, z - w.field.z) < 32) continue; k++; const q = rnd(), rot = rnd() * 3; if (q < 0.4 || id === 'city' || id === 'station') { crate(x, z, rot); if (rnd() < 0.6) crate(x + Math.cos(rot) * 1.3, z - Math.sin(rot) * 1.3, rot, 0.45); } else if (q < 0.75) cyl(x, z, 1.5, 2.7, 'hay'); else box(x, z, 1.8, 0.16, 1.15, rot, 'lowwall'); }
  // ---- trees: sal woods in the south, jungle on the hills, some everywhere
  const sal = (x, z) => Math.max(smooth(1.6, 1, Math.hypot(x + 74, z - 322) / 74 + 0.5 * (nz(x / 40, z / 40, 3) - 0.5)), smooth(235, 320, z) * smooth(70, 150, Math.abs(x)) * smooth(0.36, 0.52, nz(x / 66 + 9, z / 66, 3))); w.sal = sal; let trees = 0;
  for (let i = 0; i < 26000 && trees < 1650; i++) {
    const x = rnd.range(-394, 394), z = rnd.range(-394, 394), s = sal(x, z), hill = smooth(-215, -320, z), town = Math.max(0, 1 - Math.hypot(x - P.city.x, z - P.city.z - 10) / 105); if (rnd() > 0.045 + s * 0.6 + hill * 0.5 * smooth(0.38, 0.55, nz(x / 50 + 31, z / 50, 3)) - town * 0.03) continue;
    if (w.riverDist(x, z) < 14 || edge.at(x, z) < 1.7 || rails.at(x, z) < 4.5 || Math.hypot(x - w.field.x, z - w.field.z) < 34 || !dry(x, z, 1.2) || !off(x, z, 2.6) || !free(x, z, 1.5)) continue;
    if (P.lodge.x - 23 < x && x < P.lodge.x + 23 && z > 2 && z < 40 && Math.abs(x - P.lodge.x) < 9) continue; if (Math.abs(x + 148) < 27 && Math.abs(z - 334) < 21) continue; if (Math.abs(x - P.mukta.x) < 18 && Math.abs(z - 34) < 16) continue;
    const near = HAMLETS.some(([a, b]) => Math.hypot(x - a, z - b) < 38) || Math.hypot(x - P.gouri.x, z - P.gouri.z) < 60, k = rnd(), species = s > 0.3 && k < 0.85 ? 'sal' : near && k < 0.4 ? 'bamboo' : (w.riverDist(x, z) < 30 ? k < 0.5 : k < 0.17) ? 'palm' : hill > 0.4 && k < 0.5 ? 'sal' : hill > 0.4 && k < 0.6 ? 'bamboo' : 'mango', size = rnd.range(0.85, 1.35) * (species === 'sal' ? 1.1 : 1);
    cyl(x, z, species === 'bamboo' ? 0.7 : species === 'palm' ? 0.24 : species === 'sal' ? 0.26 * size : 0.36 * size, (species === 'mango' ? 3.2 : 7) * size, 'tree', { species, size, turn: rnd() * 6.28 }); trees++;
  }
  for (let i = 0, k = 0; i < 2500 && k < 110; i++) { const hills = rnd() < 0.75, x = rnd.range(-385, 385), z = hills ? rnd.range(-385, -235) : rnd.range(-230, 385), r = rnd.range(0.7, hills ? 2 : 1.2); if (w.riverDist(x, z) < (hills ? 12 : 3) || edge.at(x, z) < 2.4 || rails.at(x, z) < 5 || !off(x, z, 3) || !dry(x, z, 2) || !free(x, z, r + 0.8) || Math.hypot(x - w.field.x, z - w.field.z) < 34 || nz(x / 60, z / 60, 2) < 0.4) continue; cyl(x, z, r, r * 1.15, 'rock', { turn: rnd() * 6.28 }); k++; }
  // ---- boats on the river
  for (const [x, z, a] of [[-262, -196, 0.5], [-164, -142, 0.7], [-14, -104, 0.4], [66, -60, 0.9], [188, 116, 1], [270, 224, 0.9], [350, 270, 0.6], [-372, -240, 0.4]]) w.add({ type: 'box', x, z, hx: 4.2, hz: 0.85, y0: -1.5, y1: 0.42, rot: -a, kind: 'boat' });

  // ---- where people land, where vehicles stand, where loot lies
  const clear = (x, z, r) => w.inside(x, z, 6) && w.height(x, z) > 1 && w.riverDist(x, z) > 9 && dry(x, z, 1) && free(x, z, r) && w.ceilingAt(x, z, w.height(x, z) + 0.5) > 1e6;
  for (const p of w.places) for (let i = 0; i < 600 && p.spots.length < 14; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * p.r * 0.85, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (clear(x, z, 0.9) && off(x, z, 1.2)) p.spots.push({ x, z }); }
  for (const [n, list] of [[1, [0.06, 0.3, 0.42, 0.62, 0.9]], [0, [0.1, 0.45, 0.7, 0.88]], [2, [0.3, 0.75]], [3, [0.3, 0.6, 0.85]], [4, [0.35, 0.7]], [5, [0.12, 0.7]]]) for (const t of list) { const l = w.lines[n].pts.filter(p => w.inside(p[0], p[1], 14)), i0 = Math.max(1, Math.floor(t * l.length)); for (let i = i0; i < Math.min(l.length, i0 + 12); i++) { const [x, z] = l[i], [ax, az] = l[i - 1], L = Math.hypot(x - ax, z - az), nx = -(z - az) / L, nq = (x - ax) / L, px = x + nx * 1.3, pz = z + nq * 1.3; if (clear(px, pz, 2.7) && rails.at(px, pz) > 7) { w.parking.push({ x: px, z: pz, yaw: Math.atan2(-(x - ax), -(z - az)) }); break; } } }
  for (const p of w.places) { let best = null, bd = 1e9; for (const l of w.lines) if (l.kind !== 'rail') for (let i = 1; i < l.pts.length; i++) { const [x, z] = l.pts[i], [ax, az] = l.pts[i - 1], L = Math.hypot(x - ax, z - az); for (const q of [1, -1]) { const nx = (-(z - az) / L) * q, nq = ((x - ax) / L) * q, px = x + nx * (WIDTH[l.kind] + 1.9), pz = z + nq * (WIDTH[l.kind] + 1.9), d = Math.abs(Math.hypot(px - p.x, pz - p.z) - p.r * 0.75); if (d < bd && clear(px, pz, 1.5) && edge.at(px, pz) > 1.5) { bd = d; best = { x: px, z: pz, rot: Math.atan2(-nx, -nq) }; } } } p.sign = best; }
  const spot = (x, z, inside) => { const y = w.height(x, z); if (w.inside(x, z, 4) && y > 0.8 && free(x, z, 0.5)) w.lootSpots.push({ x, y, z, inside }); }, tier = (x, z) => { let t = 1; for (const p of w.places) if (Math.hypot(x - p.x, z - p.z) < p.r * 1.1) t = Math.max(t, p.tier); return t; };
  for (const h of w.houses) { const n = tier(h.x, h.z), big = h.hx > 9; const list = [[-0.55, -0.5], [0.55, -0.45], [0.5, 0.35], [-0.5, 0.3], [0.15, -0.5], [-0.8, 0.1]].slice(0, big ? 6 : n); for (const [a, b] of list) { const q = h.at(h.hx * a, h.hz * b); spot(q.x, q.z, true); } for (let i = 0; i < (big ? 3 : 1); i++) { const q = h.at(rnd.range(-h.hx, h.hx), h.hz + rnd.range(1.2, 3)); spot(q.x, q.z, false); } }
  for (const p of w.places) for (let i = 0, k = 0; i < 300 && k < 6 + p.tier * 5; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * p.r, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (clear(x, z, 0.6)) { spot(x, z, false); k++; } }
}
