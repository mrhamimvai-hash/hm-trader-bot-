import { rng, clamp, smooth, noise2 } from './rng.js';

export const HALF = 240, CELL = 3, N = (HALF * 2) / CELL;
const STEP = 0.45, BIN = 8, BINS = (HALF * 2) / BIN;

const PLACES = [
  { name: 'গ্রাম হাট', x: 5, z: 12, style: 'tin', n: 7, r: 30 },
  { name: 'লঞ্চঘাট', x: -118, z: 92, style: 'tin', n: 6, r: 27 },
  { name: 'চা বাগান', x: 98, z: -108, style: 'tin', n: 5, r: 27 },
  { name: 'পুরান পাড়া', x: 118, z: 78, style: 'brick', n: 7, r: 30 },
  { name: 'বাঁশতলা', x: -112, z: -82, style: 'tin', n: 6, r: 27 },
  { name: 'স্কুল মাঠ', x: -6, z: -138, style: 'brick', n: 4, r: 34 },
];
const ROADS = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 4], [2, 3], [4, 5]];

export function createWorld(seed, { empty = false } = {}) {
  const rnd = rng(seed), nz = noise2(seed), bins = new Map();
  const w = { seed, places: PLACES.map(p => ({ ...p })), houses: [], obstacles: [], lootSpots: [], roads: [] };
  w.field = w.places[5];

  // ---- houses are chosen first, so the ground can be levelled for them
  for (const p of w.places) {
    for (let i = 0; i < p.n; i++) {
      const a = (i / p.n) * Math.PI * 2 + rnd.range(-0.12, 0.12), d = p.r * rnd.range(0.78, 1);
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      const rot = Math.atan2(p.x - x, p.z - z) + rnd.range(-0.25, 0.25); // the door looks at the middle of the village
      w.houses.push({ x, z, rot, style: p.style, hx: p.style === 'brick' ? 4.6 : 3.9, hz: p.style === 'brick' ? 3.6 : 3, tint: rnd() });
    }
  }
  for (const [a, b] of ROADS) w.roads.push([w.places[a], w.places[b]]);
  w.roadDist = (x, z) => {
    let best = 1e9;
    for (const [a, b] of w.roads) {
      const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L, 0, 1);
      const bend = Math.sin(t * Math.PI) * 14 * Math.sin(a.x + b.z), l = Math.sqrt(L);
      best = Math.min(best, Math.hypot(x - a.x - dx * t + (dz / l) * bend, z - a.z - dz * t - (dx / l) * bend));
    }
    return best;
  };

  // ---- ground
  const raw = (x, z) => {
    const d = Math.hypot(x, z) / 222 + (nz(x / 60 + 9, z / 60) - 0.5) * 0.22;
    const land = 1 - smooth(0.78, 1, d);
    const hills = Math.pow(nz(x / 75, z / 75 + 40), 2) * 17 + nz(x / 18, z / 18, 2) * 1.2;
    return -5 + land * (7 + hills * smooth(1, 0.55, d));
  };
  for (const h of w.houses) { const p = w.places.find(q => Math.hypot(q.x - h.x, q.z - h.z) < 40); h.y = Math.max(1.6, (raw(h.x, h.z) + raw(p.x, p.z)) / 2); }
  w.field.y = Math.max(2, raw(w.field.x, w.field.z));
  const H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF;
    let y = raw(x, z);
    const f = smooth(27, 17, Math.hypot(x - w.field.x, z - w.field.z)); y += (w.field.y - y) * f;
    let near = null, nd = 1e9;
    for (const h of w.houses) { const d = Math.hypot(x - h.x, z - h.z); if (d < nd) { nd = d; near = h; } }
    if (near) y += (near.y - y) * smooth(17, 9.5, nd);
    H[j * (N + 1) + i] = y;
  }
  w.heights = H;
  // same triangle split as THREE.PlaneGeometry, so feet touch exactly the ground that is drawn
  w.height = (x, z) => {
    const gx = clamp((x + HALF) / CELL, 0, N - 1e-6), gz = clamp((z + HALF) / CELL, 0, N - 1e-6), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * (N + 1) + i;
    const a = H[k], d = H[k + 1], b = H[k + N + 1], c = H[k + N + 2];
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };

  // ---- obstacles in a grid of bins
  const binsOf = o => {
    const r = o.type === 'box' ? Math.hypot(o.hx, o.hz) : o.r, out = [];
    const f = v => clamp(Math.floor((v + HALF) / BIN), 0, BINS - 1);
    for (let j = f(o.z - r); j <= f(o.z + r); j++) for (let i = f(o.x - r); i <= f(o.x + r); i++) out.push(j * BINS + i);
    return out;
  };
  w.add = o => {
    if (o.type === 'box') { o.rot ??= 0; o.c = Math.cos(o.rot); o.s = Math.sin(o.rot); }
    w.obstacles.push(o);
    for (const b of binsOf(o)) { if (!bins.has(b)) bins.set(b, []); bins.get(b).push(o); }
    return o;
  };
  w.remove = o => {
    const cut = l => { const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); };
    cut(w.obstacles); for (const b of binsOf(o)) cut(bins.get(b));
  };
  const NONE = [];
  const at = (x, z) => bins.get(clamp(Math.floor((z + HALF) / BIN), 0, BINS - 1) * BINS + clamp(Math.floor((x + HALF) / BIN), 0, BINS - 1)) || NONE;
  function near(x, z, r) {
    const a = at(x - r, z - r), b = at(x + r, z - r), c = at(x - r, z + r), d = at(x + r, z + r);
    if (a === b && b === c && c === d) return a;
    return new Set([...a, ...b, ...c, ...d]);
  }

  const hitBox = (o, ox, oy, oz, dx, dy, dz, max) => {
    const rx = ox - o.x, rz = oz - o.z;
    let lo = 0, hi = max;
    const axis = (p, d, a, b) => {
      if (Math.abs(d) < 1e-9) return p >= a && p <= b;
      let t1 = (a - p) / d, t2 = (b - p) / d; if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > lo) lo = t1; if (t2 < hi) hi = t2; return lo <= hi;
    };
    return axis(rx * o.c - rz * o.s, dx * o.c - dz * o.s, -o.hx, o.hx) && axis(oy, dy, o.y0, o.y1) && axis(rx * o.s + rz * o.c, dx * o.s + dz * o.c, -o.hz, o.hz) ? lo : Infinity;
  };
  const hitCyl = (o, ox, oy, oz, dx, dy, dz, max) => {
    const rx = ox - o.x, rz = oz - o.z, a = dx * dx + dz * dz, b = rx * dx + rz * dz, c = rx * rx + rz * rz - o.r * o.r;
    let lo = 0, hi = max;
    if (a < 1e-12) { if (c > 0) return Infinity; } else { const q = b * b - a * c; if (q < 0) return Infinity; const s = Math.sqrt(q); lo = Math.max(0, (-b - s) / a); hi = Math.min(hi, (-b + s) / a); }
    if (Math.abs(dy) < 1e-9) { if (oy < o.y0 || oy > o.y1) return Infinity; } else { let t1 = (o.y0 - oy) / dy, t2 = (o.y1 - oy) / dy; if (t1 > t2) [t1, t2] = [t2, t1]; lo = Math.max(lo, t1); hi = Math.min(hi, t2); }
    return lo <= hi ? lo : Infinity;
  };
  /** first thing a ray meets: { t, obs } or { t, terrain } or just { t: max } */
  w.raycast = (ox, oy, oz, dx, dy, dz, max) => {
    let best = max, obs, terrain = false;
    const flat = Math.hypot(dx, dz);
    // walk the bins the ray crosses
    let i = Math.floor((ox + HALF) / BIN), j = Math.floor((oz + HALF) / BIN), t = 0;
    const si = Math.sign(dx), sj = Math.sign(dz);
    const nx = v => (dx === 0 ? Infinity : ((v + (dx > 0 ? 1 : 0)) * BIN - HALF - ox) / dx), nzz = v => (dz === 0 ? Infinity : ((v + (dz > 0 ? 1 : 0)) * BIN - HALF - oz) / dz);
    for (let k = 0; k < 200 && t <= best; k++) {
      if (i >= 0 && j >= 0 && i < BINS && j < BINS) for (const o of bins.get(j * BINS + i) || NONE) {
        const h = (o.type === 'box' ? hitBox : hitCyl)(o, ox, oy, oz, dx, dy, dz, best);
        if (h < best) { best = h; obs = o; }
      }
      if (flat < 1e-9) break;
      const a = nx(i), b = nzz(j); t = Math.min(a, b); if (a < b) i += si; else j += sj;
    }
    let prev = 0;
    for (let s = 0; s < best;) {
      s = Math.min(best, s + 1.5);
      if (oy + dy * s < w.height(ox + dx * s, oz + dz * s)) {
        let lo = prev, hi = s;
        for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (oy + dy * m < w.height(ox + dx * m, oz + dz * m)) hi = m; else lo = m; }
        if (hi < best) { best = hi; obs = undefined; terrain = true; }
        break;
      }
      prev = s; if (oy + dy * s > 60 && dy >= 0) break;
    }
    return obs ? { t: best, obs } : terrain ? { t: best, terrain } : { t: max };
  };

  const local = (o, x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * o.c - dz * o.s, dx * o.s + dz * o.c]; };
  /** push a standing person (radius r) out of everything solid */
  w.collide = (p, r, h) => {
    for (let k = 0; k < 3; k++) {
      let moved = false;
      for (const o of near(p.x, p.z, r)) {
        if (o.y1 <= p.y + STEP || o.y0 >= p.y + h || o.y0 > p.y + 1) continue; // stepped on, or overhead
        if (o.type === 'cyl') {
          const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
          if (d < m) { const q = d || 1; p.x = o.x + (d ? dx / q : 1) * m; p.z = o.z + (dz / q) * m; moved = true; }
          continue;
        }
        let [lx, lz] = local(o, p.x, p.z);
        const cx = clamp(lx, -o.hx, o.hx), cz = clamp(lz, -o.hz, o.hz), ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-6) { lx = cx + (ex / d) * r; lz = cz + (ez / d) * r; }
        else if (o.hx - Math.abs(lx) < o.hz - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * (o.hx + r); else lz = (lz < 0 ? -1 : 1) * (o.hz + r);
        p.x = o.x + lx * o.c + lz * o.s; p.z = o.z - lx * o.s + lz * o.c; moved = true;
      }
      if (!moved) break;
    }
  };
  const over = (o, x, z) => { if (o.type === 'cyl') return Math.hypot(x - o.x, z - o.z) < o.r; const [a, b] = local(o, x, z); return Math.abs(a) < o.hx && Math.abs(b) < o.hz; };
  /** the surface under feet that are at height y */
  w.groundAt = (x, z, y) => { let g = w.height(x, z); for (const o of at(x, z)) if (o.y1 <= y + STEP && o.y1 > g && over(o, x, z)) g = o.y1; return g; };
  w.ceilingAt = (x, z, y) => { let c = Infinity; for (const o of at(x, z)) if (o.y0 > y + 1 && o.y0 < c && over(o, x, z)) c = o.y0; return c; };

  if (!empty) furnish(w, rnd, nz);
  return w;
}

const WALL_H = 2.8, T = 0.14;
function buildHouse(w, h) {
  const c = Math.cos(h.rot), s = Math.sin(h.rot);
  const put = (lx, lz, hx, hz, y0, y1, kind = 'wall') => w.add({ type: 'box', x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c, hx, hz, y0: h.y + y0, y1: h.y + y1, rot: h.rot, kind, style: h.style, house: h });
  const { hx, hz } = h, D = 0.75, W = 0.65;
  // front wall with a door
  const f = (hx - D) / 2; put(-D - f, hz, f, T, -0.6, WALL_H); put(D + f, hz, f, T, -0.6, WALL_H); put(0, hz, D, T, 2.15, WALL_H);
  // back and side walls, each with a window
  const b = (hx - W) / 2; put(-W - b, -hz, b, T, -0.6, WALL_H); put(W + b, -hz, b, T, -0.6, WALL_H); put(0, -hz, W, T, -0.6, 1); put(0, -hz, W, T, 2, WALL_H);
  const sd = (hz - T - W) / 2;
  for (const q of [-1, 1]) { put(q * (hx - T), -W - sd, T, sd, -0.6, WALL_H); put(q * (hx - T), W + sd, T, sd, -0.6, WALL_H); put(q * (hx - T), 0, T, W, -0.6, 1); put(q * (hx - T), 0, T, W, 2, WALL_H); }
  put(0, 0, hx + (h.style === 'brick' ? 0.15 : 0.45), hz + (h.style === 'brick' ? 0.15 : 0.5), WALL_H, WALL_H + 0.16, 'roof');
  if (h.style === 'brick') {
    for (const q of [-1, 1]) put(q * hx, 0, 0.12, hz + 0.15, WALL_H + 0.16, WALL_H + 0.95, 'parapet');
    put(0, hz, hx, 0.12, WALL_H + 0.16, WALL_H + 0.95, 'parapet');
    const n = 8; for (let i = 0; i < n; i++) put(-hx + 0.6 + i * 0.55, -hz - 0.95, 0.275, 0.65, -0.6, ((i + 1) / n) * (WALL_H + 0.16), 'stair'); // outside stairs to the roof
    put(hx * 0.5 + 1, -hz, hx * 0.5 - 1.2, 0.12, WALL_H + 0.16, WALL_H + 0.95, 'parapet');
  }
  h.door = { x: h.x + (hz + 1.4) * s, z: h.z + (hz + 1.4) * c };
  h.at = (lx, lz) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c });
}

function furnish(w, rnd, nz) {
  for (const h of w.houses) buildHouse(w, h);
  const farFromHouses = (x, z, d) => w.houses.every(h => Math.hypot(h.x - x, h.z - z) > d);
  const free = (x, z, r) => { const p = { x, y: w.height(x, z), z }; w.collide(p, r, 1.5); return p.x === x && p.z === z; };
  const crate = (x, z, rot, s = 0.6) => { const y = w.height(x, z); w.add({ type: 'box', x, z, hx: s, hz: s, y0: y - 0.4, y1: y + s * 2, rot, kind: 'crate' }); };

  for (const p of w.places) {
    if (p !== w.field) for (let i = 0; i < 5; i++) { // cover in the open middle of a village
      const x = p.x + rnd.range(-13, 13), z = p.z + rnd.range(-13, 13); if (!farFromHouses(x, z, 8) || !free(x, z, 2)) continue;
      const y = w.height(x, z), k = rnd(), rot = rnd() * 3;
      if (k < 0.45) { crate(x, z, rot); if (rnd() < 0.6) crate(x + Math.cos(rot) * 1.3, z - Math.sin(rot) * 1.3, rot, 0.45); }
      else if (k < 0.7 && p.style === 'tin') w.add({ type: 'cyl', x, z, r: 1.5, y0: y - 0.5, y1: y + 2.7, kind: 'hay' });
      else w.add({ type: 'box', x, z, hx: 1.8, hz: 0.16, y0: y - 0.8, y1: y + 1.15, rot, kind: 'lowwall' });
    }
  }
  for (const h of w.houses) if (rnd() < 0.7) { const q = h.at(h.hx + 1.2, rnd.range(-1, 1.5)); if (free(q.x, q.z, 1)) crate(q.x, q.z, h.rot, rnd.range(0.45, 0.65)); }
  // tea garden rows
  const tea = w.places[2];
  for (let r = -5; r <= 5; r++) for (let k = -3; k <= 3; k++) {
    const x = tea.x - 48 + r * 3.1, z = tea.z + k * 7.4; if (w.height(x, z) < 1.2 || !farFromHouses(x, z, 9) || w.roadDist(x, z) < 4) continue;
    const ys = [-2.6, 0, 2.6].map(d => w.height(x, z + d));
    if (Math.max(...ys) - Math.min(...ys) > 1.6) continue;
    w.add({ type: 'box', x, z, hx: 0.6, hz: 2.9, y0: Math.min(...ys) - 0.5, y1: ys[1] + 0.85, kind: 'tea' });
  }
  // trees and rocks
  let trees = 0;
  for (let i = 0; i < 9000 && trees < 430; i++) {
    const x = rnd.range(-215, 215), z = rnd.range(-215, 215), y = w.height(x, z); if (y < 0.9) continue;
    if (!farFromHouses(x, z, 8) || w.roadDist(x, z) < 3.4 || Math.hypot(x - w.field.x, z - w.field.z) < 24 || !free(x, z, 1.6)) continue;
    const grove = nz(x / 30 + 70, z / 30, 2), coast = y < 2.6; if (!coast && grove < 0.42 && rnd() > 0.12) continue;
    const species = coast || rnd() < 0.16 ? 'palm' : Math.hypot(x - w.places[4].x, z - w.places[4].z) < 45 && rnd() < 0.7 ? 'bamboo' : 'mango';
    const size = rnd.range(0.8, 1.25);
    w.add({ type: 'cyl', x, z, r: species === 'bamboo' ? 0.7 : species === 'palm' ? 0.24 : 0.36 * size, y0: y - 1, y1: y + (species === 'mango' ? 3.2 : 7) * size, kind: 'tree', species, size, turn: rnd() * 6.28 }); trees++;
  }
  for (let i = 0; i < 90; i++) {
    const x = rnd.range(-205, 205), z = rnd.range(-205, 205), y = w.height(x, z), r = rnd.range(0.7, 1.7); if (y < 0.4 || !farFromHouses(x, z, 9) || w.roadDist(x, z) < 4 || Math.hypot(x - w.field.x, z - w.field.z) < 24 || !free(x, z, r + 1)) continue;
    w.add({ type: 'cyl', x, z, r, y0: y - 1, y1: y + r * 1.15, kind: 'rock', turn: rnd() * 6.28 });
  }
  // loot
  const spot = (x, z, inside) => { const y = w.height(x, z); if (y > 0.6 && Math.hypot(x, z) < 215 && free(x, z, 0.5)) w.lootSpots.push({ x, y, z, inside }); };
  for (const h of w.houses) {
    for (const [a, b] of [[-0.55, -0.45], [0.55, -0.4], [0.5, 0.4]]) { const q = h.at(h.hx * a, h.hz * b); spot(q.x, q.z, true); }
    for (let i = 0; i < 2; i++) { const q = h.at(rnd.range(-3, 3), h.hz + rnd.range(2.2, 5)); spot(q.x, q.z, false); }
  }
  for (let i = 0; i < 90; i++) { const p = rnd.pick(w.places), a = rnd() * 6.28, d = rnd.range(5, 58); spot(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, false); }
}
