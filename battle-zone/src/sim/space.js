import { clamp } from './rng.js';
export const STEP = 0.45; const BIN = 8;
export const hitBox = (o, ox, oy, oz, dx, dy, dz, max) => {
  const rx = ox - o.x, rz = oz - o.z;
  let lo = 0, hi = max;
  const axis = (p, d, a, b) => {
    if (Math.abs(d) < 1e-9) return p >= a && p <= b;
    let t1 = (a - p) / d, t2 = (b - p) / d; if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > lo) lo = t1; if (t2 < hi) hi = t2; return lo <= hi;
  };
  return axis(rx * o.c - rz * o.s, dx * o.c - dz * o.s, -o.hx, o.hx) && axis(oy, dy, o.y0, o.y1) && axis(rx * o.s + rz * o.c, dx * o.s + dz * o.c, -o.hz, o.hz) ? lo : Infinity;
};
export const hitCyl = (o, ox, oy, oz, dx, dy, dz, max) => {
  const rx = ox - o.x, rz = oz - o.z, a = dx * dx + dz * dz, b = rx * dx + rz * dz, c = rx * rx + rz * rz - o.r * o.r;
  let lo = 0, hi = max;
  if (a < 1e-12) { if (c > 0) return Infinity; } else { const q = b * b - a * c; if (q < 0) return Infinity; const s = Math.sqrt(q); lo = Math.max(0, (-b - s) / a); hi = Math.min(hi, (-b + s) / a); }
  if (Math.abs(dy) < 1e-9) { if (oy < o.y0 || oy > o.y1) return Infinity; } else { let t1 = (o.y0 - oy) / dy, t2 = (o.y1 - oy) / dy; if (t1 > t2) [t1, t2] = [t2, t1]; lo = Math.max(lo, t1); hi = Math.min(hi, t2); }
  return lo <= hi ? lo : Infinity;
};
const local = (o, x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * o.c - dz * o.s, dx * o.s + dz * o.c]; };
/** push somebody of radius r out of one solid thing; true when he had to move */
export function push(o, p, r) {
  if (o.type === 'cyl') {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
    if (d < m) { const q = d || 1; p.x = o.x + (d ? dx / q : 1) * m; p.z = o.z + (dz / q) * m; return true; }
    return false;
  }
  let [lx, lz] = local(o, p.x, p.z);
  if (o.shut) { if (Math.abs(lx) >= o.hx + r || Math.abs(lz) >= o.hz + r) return false; // against a wall: out to the sides that are open, never into the wall
    const S = o.shut, inx = S[0] && lx < -o.hx ? -o.hx : S[1] && lx > o.hx ? o.hx : lx, inz = S[2] && lz < -o.hz ? -o.hz : S[3] && lz > o.hz ? o.hz : lz;
    if (Math.abs(inx) <= o.hx && Math.abs(inz) <= o.hz) { let best = 1e9, side = -1; [inx + o.hx, o.hx - inx, inz + o.hz, o.hz - inz].forEach((q, i) => { if (!S[i] && q < best) { best = q; side = i; } }); if (side >= 0) { if (side < 2) lx = (side ? 1 : -1) * (o.hx + r); else lz = (side === 3 ? 1 : -1) * (o.hz + r); p.x = o.x + lx * o.c + lz * o.s; p.z = o.z - lx * o.s + lz * o.c; return true; } return false; }
  }
  const cx = clamp(lx, -o.hx, o.hx), cz = clamp(lz, -o.hz, o.hz), ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez);
  if (d >= r) return false;
  if (d > 1e-6) { lx = cx + (ex / d) * r; lz = cz + (ez / d) * r; }
  else if (o.hx - Math.abs(lx) < o.hz - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * (o.hx + r); else lz = (lz < 0 ? -1 : 1) * (o.hz + r);
  p.x = o.x + lx * o.c + lz * o.s; p.z = o.z - lx * o.s + lz * o.c; return true;
}
export const over = (o, x, z) => { if (o.type === 'cyl') return Math.hypot(x - o.x, z - o.z) < o.r; const [a, b] = local(o, x, z); return Math.abs(a) < o.hx && Math.abs(b) < o.hz; };
/** gives a world its ground (a grid of heights) and its solid things: walking, bumping into walls, rays */
export function space(w, { half: HALF, cell: CELL, H }) {
  const N = (HALF * 2) / CELL, BINS = Math.ceil((HALF * 2) / BIN), bins = new Map();
  Object.assign(w, { half: HALF, cell: CELL, n: N, heights: H });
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
  /** the map as it was built: takes away what a match has put on it */
  let built = Infinity; w.seal = () => { built = w.obstacles.length; return w; }; w.clear = () => { for (const o of w.obstacles.slice(built)) w.remove(o); return w; };
  const NONE = [];
  const at = (x, z) => bins.get(clamp(Math.floor((z + HALF) / BIN), 0, BINS - 1) * BINS + clamp(Math.floor((x + HALF) / BIN), 0, BINS - 1)) || NONE;
  function near(x, z, r) {
    const a = at(x - r, z - r), b = at(x + r, z - r), c = at(x - r, z + r), d = at(x + r, z + r);
    if (a === b && b === c && c === d) return a;
    return new Set([...a, ...b, ...c, ...d]);
  }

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

  /** push a standing person (radius r) out of everything solid */
  w.collide = (p, r, h) => {
    for (let k = 0; k < 3; k++) {
      let moved = false;
      for (const o of near(p.x, p.z, r)) {
        if (o.y1 <= p.y + STEP || o.y0 >= p.y + h || o.y0 > p.y + 1) continue; // stepped on, or overhead
        if (push(o, p, r)) moved = true;
      }
      if (!moved) break;
    }
  };
  /** the surface under feet that are at height y */
  w.groundAt = (x, z, y) => { let g = w.height(x, z); for (const o of at(x, z)) if (o.y1 <= y + STEP && o.y1 > g && over(o, x, z)) g = o.y1; return g; };
  w.ceilingAt = (x, z, y) => { let c = Infinity; for (const o of at(x, z)) if (o.y0 > y + 1 && o.y0 < c && over(o, x, z)) c = o.y0; return c; };
  /** what wheels stand on: the ground, or a bridge that is not above them */
  w.floor = function (x, z, y) { let g = this.height(x, z); for (const o of at(x, z)) if (o.kind === 'deck' && o.y1 <= y + 1.2 && o.y1 > g && over(o, x, z)) g = o.y1; return g; };
  return w;
}
