import { smooth, clamp } from './rng.js';
/** The real town of Mymensingh, 1 : 1 (tools/mymensingh/pack.py): every house, street, pond and the river. x east, z south, metres. */
export const CHUNK = 128, WATER = -0.8, FLOOR = 3.1;
export const WIDTH = { trunk: 11, primary: 9.5, secondary: 8, tertiary: 6.5, unclassified: 4.6, residential: 3.8, living_street: 3, service: 3, track: 2.6, pedestrian: 3, footway: 1.6, path: 1.4, steps: 1.6, rail: 3.2 };
const GRID = 4, N = CHUNK / GRID; // metres between two heights of the river bed

export function readTown(buf, js) {
  const [X0, Z0, X1, Z1] = js.box, n = js.count, [ux, uz, uhx, uhz] = [0, 1, 2, 3].map(k => new Uint16Array(buf, k * n * 2, n)), [urot, uf] = [0, 1].map(k => new Uint8Array(buf, n * 8 + k * n, n)), cols = Math.ceil((X1 - X0) / CHUNK), rows = Math.ceil((Z1 - Z0) / CHUNK);
  const chunkOf = (x, z) => [Math.floor((x - X0) / CHUNK), Math.floor((z - Z0) / CHUNK)], inside = (i, j) => i >= 0 && j >= 0 && i < cols && j < rows;
  const house = i => ({ id: i, x: ux[i] / 5 + X0, z: uz[i] / 5 + Z0, hx: uhx[i] / 20, hz: uhz[i] / 20, rot: (urot[i] / 128) * Math.PI, floors: uf[i] & 15, kind: uf[i] >> 4, seed: ((Math.imul(ux[i] + 7, 73856093) ^ Math.imul(uz[i] + 3, 19349663)) >>> 0) % 9973 / 9973 });
  const start = new Uint32Array(cols * rows + 1), cell = i => { const [a, b] = chunkOf(ux[i] / 5 + X0, uz[i] / 5 + Z0); return Math.min(rows - 1, b) * cols + Math.min(cols - 1, a); };
  // the file is sorted by squares; a house whose rounded middle fell over an edge is moved to where it belongs
  const order = Uint32Array.from({ length: n }, (_, i) => i), at = Uint32Array.from(order, cell); order.sort((a, b) => at[a] - at[b] || a - b); const bigger = new Uint32Array(n); order.forEach((o, i) => { bigger[i] = o; start[at[o] + 1]++; }); for (let i = 0; i < cols * rows; i++) start[i + 1] += start[i];
  const housesIn = (i, j) => (inside(i, j) ? [start[j * cols + i], start[j * cols + i + 1]] : [0, 0]), get = k => ({ ...house(bigger[k]), id: k });
  // ---- streets, by squares of 64 m
  const S = 64, bins = new Map(), key = (a, b) => a * 4096 + b;
  const lines = js.lines.map(([k, nm, up, q], id) => { const pts = q.map(v => v / 5), at = [0], kind = js.kinds[k]; for (let i = 2; i < pts.length; i += 2) at.push(at[at.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1])); const len = at[at.length - 1], l = { id, kind, name: nm < 0 ? null : js.names[nm], up: !!up, pts, at, len, w: WIDTH[kind], rise: up && len < 700 ? Math.min(5, len / 14) : 0, ramp: Math.min(70, len * 0.42) };
    for (let i = 0; i + 3 < pts.length; i += 2) { const a = [Math.min(pts[i], pts[i + 2]), Math.min(pts[i + 1], pts[i + 3]), Math.max(pts[i], pts[i + 2]), Math.max(pts[i + 1], pts[i + 3])].map((v, k) => Math.floor((v + (k < 2 ? -14 : 14) - (k % 2 ? Z0 : X0)) / S)); for (let u = a[0]; u <= a[2]; u++) for (let v = a[1]; v <= a[3]; v++) { const kk = key(u, v); if (!bins.has(kk)) bins.set(kk, []); bins.get(kk).push([l, i]); } } return l; });
  const none = [], near = (x, z) => bins.get(key(Math.floor((x - X0) / S), Math.floor((z - Z0) / S))) || none;
  const deck = (l, s) => l.rise * smooth(0, l.ramp, s) * smooth(0, l.ramp, l.len - s);
  const foot = ([l, i], x, z) => { const p = l.pts, ax = p[i], az = p[i + 1], bx = p[i + 2] - ax, bz = p[i + 3] - az, L = Math.hypot(bx, bz) || 1, t = clamp(((x - ax) * bx + (z - az) * bz) / (L * L), 0, 1); return { d: Math.hypot(x - ax - bx * t, z - az - bz * t), s: l.at[i / 2] + t * L, dx: bx / L, dz: bz / L, line: l }; };
  /** the street next to a point, or null when none is within about 14 m */
  const roadAt = (x, z, ok = l => l.kind !== 'rail') => { let best = null; for (const e of near(x, z)) { if (!ok(e[0])) continue; const f = foot(e, x, z); if (!best || f.d < best.d) best = f; } if (best) best.name = best.line.name; return best; };
  // ---- water: a grid of heights for every square that has some
  const ring = a => { const o = { p: a, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (let i = 0; i < a.length; i += 2) { o.x0 = Math.min(o.x0, a[i]); o.x1 = Math.max(o.x1, a[i]); o.z0 = Math.min(o.z0, a[i + 1]); o.z1 = Math.max(o.z1, a[i + 1]); } return o; };
  const has = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  const edge = (p, x, z, closed) => { let d = 1e9; for (let i = closed ? 0 : 2, j = closed ? p.length - 2 : 0; i < p.length; j = i, i += 2) { const bx = p[i] - p[j], bz = p[i + 1] - p[j + 1], t = clamp(((x - p[j]) * bx + (z - p[j + 1]) * bz) / (bx * bx + bz * bz || 1), 0, 1), q = (x - p[j] - bx * t) ** 2 + (z - p[j + 1] - bz * t) ** 2; if (q < d) d = q; } return Math.sqrt(d); };
  const waters = js.water.map(w => ({ ...ring(w.p), k: w.k, holes: w.h })), canals = js.canals.map(p => ({ ...ring(p), k: 'canal', holes: none })), wet = [...waters, ...canals], byChunk = new Map(), beds = new Map();
  wet.forEach(w => { const a = chunkOf(w.x0 - 4, w.z0 - 4), b = chunkOf(w.x1 + 4, w.z1 + 4); for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) { const k = key(i + 9, j + 9); if (!byChunk.has(k)) byChunk.set(k, []); byChunk.get(k).push(w); } });
  const depth = (w, x, z) => { if (w.k === 'canal') return -1.7 * smooth(3.4, 1.2, edge(w.p, x, z, false)); if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1 || !has(w.p, x, z) || w.holes.some(h => has(h, x, z))) return 0; let d = edge(w.p, x, z, true); for (const h of w.holes) d = Math.min(d, edge(h, x, z, true)); return w.k === 'river' ? -3.6 * smooth(-1, 9, d) : -2 * smooth(-1.2, 3.4, d); };
  /** heights of the ground every 4 m, (33 x 33), or null where all is flat */
  function bed(i, j) {
    const k = key(i + 9, j + 9); if (beds.has(k)) return beds.get(k); const list = byChunk.get(k); let g = null;
    if (list) { g = new Float32Array((N + 1) ** 2); for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const x = X0 + i * CHUNK + a * GRID, z = Z0 + j * CHUNK + b * GRID; let y = 0; for (const w of list) y = Math.min(y, depth(w, x, z)); g[b * (N + 1) + a] = y; } if (!g.some(v => v < 0)) g = null; }
    beds.set(k, g); return g;
  }
  const ground = (x, z) => { const [i, j] = chunkOf(x, z), g = bed(i, j); if (!g) return 0; const u = (x - X0 - i * CHUNK) / GRID, v = (z - Z0 - j * CHUNK) / GRID, a = Math.min(N - 1, Math.floor(u)), b = Math.min(N - 1, Math.floor(v)), f = u - a, h = v - b, q = b * (N + 1) + a; return (g[q] * (1 - f) + g[q + 1] * f) * (1 - h) + (g[q + N + 1] * (1 - f) + g[q + N + 2] * f) * h; };
  /** what carries somebody who is at height y: ground, street or bridge */
  const floor = (x, z, y) => { let h = ground(x, z); for (const e of near(x, z)) { const f = foot(e, x, z); if (f.d > e[0].w / 2 + 0.3) continue; const s = deck(e[0], f.s); if (s <= y + 0.8 && s > h) h = s; } return h; };
  const around = (x, z, r, f) => { const a = chunkOf(x - r - 20, z - r - 20), b = chunkOf(x + r + 20, z + r + 20); for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) { const [p, q] = housesIn(i, j); for (let k = p; k < q; k++) { const o = bigger[k], dx = x - (ux[o] / 5 + X0), dz = z - (uz[o] / 5 + Z0), R = uhx[o] / 20 + uhz[o] / 20 + r; if (Math.abs(dx) < R && Math.abs(dz) < R) f(k, dx, dz); } } };
  function collide(p, r) { around(p.x, p.z, r, k => { const h = get(k); if (p.y > h.floors * FLOOR) return; const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = p.x - h.x, dz = p.z - h.z, u = dx * c - dz * s, v = dx * s + dz * c, a = clamp(u, -h.hx, h.hx), b = clamp(v, -h.hz, h.hz); let nu = u, nv = v;
    if (a === u && b === v) { if (h.hx - Math.abs(u) < h.hz - Math.abs(v)) nu = Math.sign(u || 1) * (h.hx + r); else nv = Math.sign(v || 1) * (h.hz + r); } else { const d = Math.hypot(u - a, v - b); if (d >= r) return; nu = a + ((u - a) / d) * r; nv = b + ((v - b) / d) * r; } p.x = h.x + nu * c + nv * s; p.z = h.z - nu * s + nv * c; }); return p; }
  /** how far the next wall is; more than `far` counts as `far` */
  const wall = (x, z, far = 8) => { let d = far; around(x, z, far, k => { const h = get(k), c = Math.cos(h.rot), s = Math.sin(h.rot), dx = x - h.x, dz = z - h.z; d = Math.min(d, Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - h.hx), Math.max(0, Math.abs(dx * s + dz * c) - h.hz))); }); return d; };
  /** 0 in the fields, 1 where house stands by house */
  const dense = (i, j) => { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const [p, q] = housesIn(i + a, j + b); s += (q - p) * (a || b ? 1 : 2); } return clamp(s / 10 / 62, 0, 1); };
  const crowd = (x, z) => { const u = (x - X0) / CHUNK - 0.5, v = (z - Z0) / CHUNK - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (dense(i, j) * (1 - f) + dense(i + 1, j) * f) * (1 - g) + (dense(i, j + 1) * (1 - f) + dense(i + 1, j + 1) * f) * g; };
  /** the same over half a kilometre: tells open ground inside the town from fields */
  const wide = new Map(), region1 = (i, j) => { const k = key(i + 9, j + 9); if (!wide.has(k)) { let s = 0; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) s += Math.min(1, dense(i + a, j + b)); wide.set(k, s / 81); } return wide.get(k); };
  const region = (x, z) => { const u = (x - X0) / CHUNK - 0.5, v = (z - Z0) / CHUNK - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (region1(i, j) * (1 - f) + region1(i + 1, j) * f) * (1 - g) + (region1(i, j + 1) * (1 - f) + region1(i + 1, j + 1) * f) * g; };
  const linesIn = (i, j) => { const out = new Set(); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (const [l] of bins.get(key(i * 2 + a, j * 2 + b)) || none) out.add(l); return out; };
  return { X0, Z0, X1, Z1, cols, rows, count: n, house: get, housesIn, chunkOf, lines, linesIn, roadAt, deck, ground, floor, bed, collide, wall, crowd, region, land: js.land.map(l => ({ ...ring(l.p), k: l.k, n: l.n })), has, places: js.places };
}
