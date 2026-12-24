import { clamp } from './rng.js';
/** Paths around houses for bots: the map as 1 m squares, open or blocked. Doors count, moving things do not. */
export function makeNav(w) {
  const n = w.half * 2, shut = new Uint8Array(n * n), cost = new Float32Array(n * n), from = new Int32Array(n * n), mark = new Int32Array(n * n); let run = 0;
  for (const o of w.obstacles) { if (o.kind === 'car') continue; const g = w.height(o.x, o.z); if (o.kind === 'deck' || o.kind === 'pier' || o.kind === 'rail' || o.y1 < g + 0.45 || o.y0 > g + 1.5) continue; const R = (o.type === 'box' ? Math.hypot(o.hx, o.hz) : o.r) + 0.42, f = v => clamp(Math.floor(v + w.half), 0, n - 1);
    for (let j = f(o.z - R); j <= f(o.z + R); j++) for (let i = f(o.x - R); i <= f(o.x + R); i++) { const dx = i + 0.5 - w.half - o.x, dz = j + 0.5 - w.half - o.z; if (o.type === 'cyl' ? Math.hypot(dx, dz) < o.r + 0.4 : Math.abs(dx * o.c - dz * o.s) < o.hx + 0.4 && Math.abs(dx * o.s + dz * o.c) < o.hz + 0.4) shut[j * n + i] = 1; } }
  const cell = (x, z) => clamp(Math.floor(z + w.half), 0, n - 1) * n + clamp(Math.floor(x + w.half), 0, n - 1), at = k => ({ x: (k % n) + 0.5 - w.half, z: Math.floor(k / n) + 0.5 - w.half });
  /** is the straight way open */
  const open = (a, b) => { const L = Math.hypot(b.x - a.x, b.z - a.z), m = Math.ceil(L / 0.7); for (let i = 1; i <= m; i++) if (shut[cell(a.x + ((b.x - a.x) * i) / m, a.z + ((b.z - a.z) * i) / m)]) return false; return true; };
  /** corners to walk to, one after the other; when the way is long, as far as `limit` squares of searching reach */
  function path(a, b, limit = 2600) {
    const s = cell(a.x, a.z), t = cell(b.x, b.z), tx = t % n, tz = Math.floor(t / n), far = k => { const x = Math.abs((k % n) - tx), z = Math.abs(Math.floor(k / n) - tz); return Math.max(x, z) + 0.414 * Math.min(x, z); }, heap = [], key = [];
    const push = (k, f) => { let i = heap.length; heap.push(k); key.push(f); while (i) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = k; key[i] = f; };
    const pop = () => { const top = heap[0], k = heap.pop(), f = key.pop(), m = heap.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && key[c + 1] < key[c]) c++; if (key[c] >= f) break; heap[i] = heap[c]; key[i] = key[c]; i = c; } heap[i] = k; key[i] = f; } return top; };
    run += 2; mark[s] = run; cost[s] = 0; from[s] = -1; push(s, far(s)); let best = s, bf = far(s);
    for (let q = 0; heap.length && q < limit; q++) { const k = pop(); if (mark[k] === run + 1) { q--; continue; } mark[k] = run + 1; const h = far(k); if (h < bf) { bf = h; best = k; } if (k === t) break; const x = k % n, z = Math.floor(k / n);
      for (let d = 0; d < 9; d++) { if (d === 4) continue; const dx = (d % 3) - 1, dz = Math.floor(d / 3) - 1, i = x + dx, j = z + dz; if (i < 0 || j < 0 || i >= n || j >= n) continue; const m = j * n + i; if (mark[m] === run + 1 || (shut[m] && !shut[k]) || (dx && dz && !shut[k] && (shut[z * n + i] || shut[j * n + x]))) continue; const c = cost[k] + (dx && dz ? 1.414 : 1) + (shut[m] ? 3 : 0); if (mark[m] !== run || c < cost[m]) { mark[m] = run; cost[m] = c; from[m] = k; push(m, c + far(m)); } } }
    const all = []; for (let k = best; k !== -1; k = from[k]) all.push(at(k)); all.reverse(); const out = []; let p = a; for (let i = 0; i < all.length;) { let j = i; while (j + 1 < all.length && j - i < 40 && open(p, all[j + 1])) j++; out.push(all[j]); p = all[j]; i = j + 1; } return out;
  }
  return { shut, cell, open, path };
}
