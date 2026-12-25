import { fitOut } from './rooms.js';
import { rng, clamp, smooth, noise2 } from './rng.js'; import { space } from './space.js'; import { createCity } from './city.js'; import { ZONES } from './config.js';

export const HALF = 240, CELL = 3, N = (HALF * 2) / CELL;
const EDGE = 222;

const PLACES = [
  { name: 'গ্রাম হাট', x: 5, z: 12, style: 'tin', n: 7, r: 30 },
  { name: 'লঞ্চঘাট', x: -118, z: 92, style: 'tin', n: 6, r: 27 },
  { name: 'চা বাগান', x: 98, z: -108, style: 'tin', n: 5, r: 27 },
  { name: 'পুরান পাড়া', x: 118, z: 78, style: 'brick', n: 7, r: 30 },
  { name: 'বাঁশতলা', x: -112, z: -82, style: 'tin', n: 6, r: 27 },
  { name: 'স্কুল মাঠ', x: -6, z: -138, style: 'brick', n: 4, r: 34 },
];
const ROADS = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 4], [2, 3], [4, 5]];

/** the village island for a number, the big Mymensingh map for 'city' */
export function createWorld(seed, { empty = false } = {}) {
  if (seed === 'city') return createCity();
  const rnd = rng(seed), nz = noise2(seed);
  const w = { seed, places: PLACES.map(p => ({ ...p })), houses: [], obstacles: [], lootSpots: [], roads: [] };
  w.rules = { zones: ZONES, r0: 245, shift: 105, open: 190, cars: 218, air: { from: -235, to: 260, auto: 185, off: 40, speed: 32, reach: 165 } };
  w.keep = (p, m = EDGE) => { const e = Math.hypot(p.x, p.z); if (e <= m) return false; p.x *= m / e; p.z *= m / e; return true; }; w.inside = (x, z, m = EDGE) => Math.hypot(x, z) <= m;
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
  space(w, { half: HALF, cell: CELL, H });
  if (!empty) { furnish(w, rnd, nz); fitOut(w); }
  return w.seal();
}

const WALL_H = 2.8, T = 0.14;
export function buildHouse(w, h) {
  const c = Math.cos(h.rot), s = Math.sin(h.rot);
  const put = (lx, lz, hx, hz, y0, y1, kind = 'wall') => w.add({ type: 'box', x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c, hx, hz, y0: h.y + y0, y1: h.y + y1, rot: h.rot, kind, style: h.style, house: h });
  const { hx, hz } = h, D = 0.75, W = 0.65;
  // front wall with a door
  const f = (hx - D) / 2; put(-D - f, hz, f, T, -0.6, WALL_H); put(D + f, hz, f, T, -0.6, WALL_H); put(0, hz, D, T, 2.15, WALL_H);
  // back and side walls, each with a window
  const b = (hx - W) / 2; put(-W - b, -hz, b, T, -0.6, WALL_H); put(W + b, -hz, b, T, -0.6, WALL_H); put(0, -hz, W, T, -0.6, 1); put(0, -hz, W, T, 2, WALL_H);
  const sd = (hz - T - W) / 2;
  for (const q of [-1, 1]) { put(q * (hx - T), -W - sd, T, sd, -0.6, WALL_H); put(q * (hx - T), W + sd, T, sd, -0.6, WALL_H); put(q * (hx - T), 0, T, W, -0.6, 1); put(q * (hx - T), 0, T, W, 2, WALL_H); }
  h.windows = [...(h.style === 'brick' ? [] : [[0, -hz, 0, -1]]), [T - hx, 0, -1, 0], [hx - T, 0, 1, 0]].map(([lx, lz, nx, nz]) => ({ x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c, y: h.y + 1, nx: nx * c + nz * s, nz: -nx * s + nz * c, w: W }));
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
