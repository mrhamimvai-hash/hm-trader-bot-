import { CHUNK, FLOOR, TREES } from './town.js'; import { STEP, hitBox, hitCyl, push, over } from './space.js'; import { furnish } from './furnish.js'; import { putCar, specOf } from './cars.js';
/** The district as a world to walk and drive in. Numbers of 40 km are too coarse for moving pictures, so 0, 0 of this world lies where the visitor is
 *  and is moved along with him (`shift`); `ox`, `oz` is that point in the district. */
const BIN = 16, M = CHUNK / BIN, TRUNK = TREES.map(t => t.r), NONE = [];
export const FAR_OUT = 3000, FLEET = ['jeep', 'bike', 'super', 'pickup', 'amphi'];

export function createRoam(town, start = town.towns[0]) {
  const w = { kind: 'roam', town, half: 480, obstacles: [], houses: [], places: [], roads: [], lootSpots: [], rules: { zones: [], cars: 0 }, ox: 0, oz: 0, start: { ...start } };
  // ---- houses and trees, made square by square and kept while they are needed
  let old = new Map(), now = new Map(); const solids = (i, j) => { const k = i * 4096 + j; let v = now.get(k) || old.get(k); if (!v) {
    v = Array.from({ length: M * M }, () => []); const x0 = town.X0 + i * CHUNK, z0 = town.Z0 + j * CHUNK, put = o => { const r = o.type === 'box' ? Math.hypot(o.hx, o.hz) : o.r, f = (q, b) => Math.floor((q - b) / BIN); for (let a = Math.max(0, f(o.x - r, x0)); a <= Math.min(M - 1, f(o.x + r, x0)); a++) for (let b = Math.max(0, f(o.z - r, z0)); b <= Math.min(M - 1, f(o.z + r, z0)); b++) v[b * M + a].push(o); };
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const [p, q] = town.housesIn(a, b); for (let n = p; n < q; n++) { const h = town.house(n), R = Math.hypot(h.hx, h.hz); if (h.x + R < x0 || h.x - R > x0 + CHUNK || h.z + R < z0 || h.z - R > z0 + CHUNK) continue; put({ type: 'box', kind: 'house', x: h.x, z: h.z, hx: h.hx, hz: h.hz, y0: -3, y1: h.floors * FLOOR + (h.kind === 2 ? 0.3 : 0), rot: h.rot, c: Math.cos(h.rot), s: Math.sin(h.rot) }); } }
    for (const t of town.treesIn(i, j)) put({ type: 'cyl', kind: 'tree', x: t.x, z: t.z, r: TRUNK[t.kind] * t.size, y0: -1, y1: 5 * t.size });
    const f = furnish(town, i, j); for (const q of f.young) put({ type: 'cyl', kind: 'tree', x: q.x, z: q.z, r: 0.16, y0: -1, y1: 2 }); for (const q of f.lamp) put({ type: 'cyl', kind: 'post', x: q.x, z: q.z, r: 0.15, y0: -1, y1: 8 }); for (const q of f.bench) put({ type: 'box', kind: 'bench', x: q.x, z: q.z, hx: 0.85, hz: 0.25, y0: -1, y1: 0.9, rot: q.rot, c: Math.cos(q.rot), s: Math.sin(q.rot) });
    for (const q of f.monument) { const b = (hx, hz, y1) => put({ type: 'box', kind: 'monument', x: q.x, z: q.z, hx, hz, y0: -1, y1, rot: q.rot, c: Math.cos(q.rot), s: Math.sin(q.rot) }); b(3.4, 3.4, 0.3); b(2.75, 2.75, 0.6); b(2.1, 2.1, 0.9); b(1.45, 1.45, 2.8); b(0.77, 0.25, 7.2); }
    for (const q of f.sheet) for (const e of [-1.7, 1.7]) put({ type: 'cyl', kind: 'post', x: q.x + Math.cos(q.rot) * e, z: q.z - Math.sin(q.rot) * e, r: 0.12, y0: -1, y1: 3.4 }); }
    if (now.size > 80) { old = now; now = new Map(); } now.set(k, v); return v; };
  /** what stands around a point of the district */
  const near = (x, z, r) => { let first = null, all = null; const f = q => Math.floor(q / BIN), a0 = f(x - r - town.X0), a1 = f(x + r - town.X0), b0 = f(z - r - town.Z0), b1 = f(z + r - town.Z0); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { if (a < 0 || b < 0 || a >= town.cols * M || b >= town.rows * M) continue; const l = solids(Math.floor(a / M), Math.floor(b / M))[(b % M) * M + (a % M)]; if (!first) first = l; else { all ||= new Set(first); for (const o of l) all.add(o); } } return all || first || NONE; };
  w.at = (x, z) => ({ x: x + w.ox, z: z + w.oz });
  w.height = (x, z) => town.ground(x + w.ox, z + w.oz);
  w.floor = (x, z, y) => town.floor(x + w.ox, z + w.oz, y);
  w.groundAt = (x, z, y) => { let g = w.floor(x, z, y); const X = x + w.ox, Z = z + w.oz; for (const o of near(X, Z, 0)) if (o.y1 <= y + STEP && o.y1 > g && over(o, X, Z)) g = o.y1; for (const o of w.obstacles) if (o.y1 <= y + STEP && o.y1 > g && over(o, x, z)) g = o.y1; return g; };
  w.ceilingAt = () => Infinity;
  w.collide = (p, r, h) => { const q = { x: p.x + w.ox, y: p.y, z: p.z + w.oz }; for (let k = 0; k < 4; k++) { let moved = false; for (const o of near(q.x, q.z, r)) if (o.y1 > p.y + STEP && o.y0 < p.y + h && push(o, q, r)) moved = true; if (town.hold(q, r)) moved = true; if (w.obstacles.length) { q.x -= w.ox; q.z -= w.oz; for (const o of w.obstacles) if (o.y1 > p.y + STEP && o.y0 < p.y + h && o.y0 <= p.y + 1 && push(o, q, r)) moved = true; q.x += w.ox; q.z += w.oz; } if (!moved) return; p.x = q.x - w.ox; p.z = q.z - w.oz; } };
  w.raycast = (x, y, z, dx, dy, dz, max) => {
    let best = max, obs, terrain = false; const X = x + w.ox, Z = z + w.oz, seen = new Set(), n = Math.ceil(max / 12); for (let k = 0; k < n; k++) { const s = ((k + 0.5) * max) / n; if (s - max / n > best) break; for (const o of near(X + dx * s, Z + dz * s, max / n / 2 + 0.1)) { if (seen.has(o)) continue; seen.add(o); const t = (o.type === 'box' ? hitBox : hitCyl)(o, X, y, Z, dx, dy, dz, best); if (t < best) { best = t; obs = o; } } }
    for (const o of w.obstacles) { const t = (o.type === 'box' ? hitBox : hitCyl)(o, x, y, z, dx, dy, dz, best); if (t < best) { best = t; obs = o; } }
    if (dy < 0) for (let s = 0; s < best;) { const a = s; s = Math.min(best, s + 1); if (y + dy * s < w.height(x + dx * s, z + dz * s)) { best = a + (s - a) / 2; obs = undefined; terrain = true; break; } }
    return obs ? { t: best, obs } : terrain ? { t: best, terrain } : { t: max };
  };
  w.roadDist = (x, z) => { const q = town.roadAt(x + w.ox, z + w.oz, l => l.kind !== 'rail'); return q ? Math.max(0, q.d - q.line.w / 2) : 99; };
  w.inside = (x, z) => town.within(x + w.ox, z + w.oz);
  /** nobody leaves the district: back to where he last was inside */
  const good = new WeakMap(); w.keep = p => { const X = p.x + w.ox, Z = p.z + w.oz; if (town.within(X, Z)) { const g = good.get(p); if (g) { g.x = X; g.z = Z; } else good.set(p, { x: X, z: Z }); return false; } const g = good.get(p); w.edge = true; if (g) { p.x = g.x - w.ox; p.z = g.z - w.oz; } return true; };
  w.add = o => { if (o.type === 'box') { o.rot ??= 0; o.c = Math.cos(o.rot); o.s = Math.sin(o.rot); } w.obstacles.push(o); return o; }; w.remove = o => { const i = w.obstacles.indexOf(o); if (i >= 0) w.obstacles.splice(i, 1); }; w.clear = () => { w.obstacles.length = 0; return w; }; w.seal = () => w;
  /** a new visit: 0, 0 lies at this point of the district */
  w.goTo = p => { w.start = { yaw: 0, ...p }; w.ox = Math.round(p.x); w.oz = Math.round(p.z); return w.clear(); };
  /** where one stands: street, the nearest place with a name, upazila */
  w.whereAt = (x, z) => { const X = x + w.ox, Z = z + w.oz, q = town.roadAt(X, Z), p = town.placeAt(X, Z), u = town.upazilaAt(X, Z); return { street: q && q.d < q.line.w / 2 + 6 ? q.name : null, place: p && p.bn, placeEn: p && p.name, upazila: u && u.bn, upazilaEn: u && u.en }; };
  return w.goTo(start);
}
/** two lines about where one is: the street or the place, then what it belongs to; no name twice */
export function whereText(q, en) { const N = s => (s || '').normalize('NFC'), p = N(en ? q.placeEn : q.place), u = N(en ? q.upazilaEn : q.upazila), top = N(q.street) || p || u, rest = []; for (const s of [p, u]) if (s && !top.includes(s) && !s.startsWith(top) && !rest.some(r => s.startsWith(r) || r.includes(s))) rest.push(s); return [top, rest.join(', ')]; }
/** moves 0, 0 to where the visitor is, once he is far out; returns how far everything drawn has to move */
export function recentre(m) {
  const w = m.world, me = m.players[0]; if (Math.hypot(me.x, me.z) < FAR_OUT) return null; const dx = Math.round(me.x / CHUNK) * CHUNK, dz = Math.round(me.z / CHUNK) * CHUNK; w.ox += dx; w.oz += dz;
  const mv = o => { if (o) { o.x -= dx; o.z -= dz; } }; for (const p of m.players) { mv(p); mv(p.was); } for (const c of m.cars) { mv(c); mv(c.was); mv(c.goal); } for (const p of m.folk) { mv(p); mv(p.was); } for (const o of w.obstacles) mv(o); return { x: dx, z: dz };
}
/** a free spot on the side of a street near a point, or null */
export function kerb(m, x, z, k, from = 5, far = 60) {
  const w = m.world, t = w.town, X = x + w.ox, Z = z + w.oz; let best = null, bd = far + 25;
  const [ci, cj] = t.chunkOf(X, Z); for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const l of t.linesIn(i, j)) { if (l.kind === 'rail' || l.w < 2.5 || l.rise > 0.5) continue;
    for (let q = 0; q + 3 < l.pts.length; q += 2) { const ax = l.pts[q], az = l.pts[q + 1], L = l.at[q / 2 + 1] - l.at[q / 2], ux = (l.pts[q + 2] - ax) / (L || 1), uz = (l.pts[q + 3] - az) / (L || 1), mid = Math.max(0, Math.min(L, (X - ax) * ux + (Z - az) * uz)), on = Math.max(0, l.w / 2 - k.hx - 0.3), beside = l.w / 2 + k.hx * 0.7;
      for (const off of [beside, on]) for (const e of [0, 6, -6, 12, -12, 18, -18, 26, -26, 34, -34, 44, -44]) { const s = mid + e; if (s < 0 || s > L) continue; const px = ax + ux * s + uz * off - w.ox, pz = az + uz * s - ux * off - w.oz, d = Math.hypot(px - x, pz - z) + (off === on ? 25 : 0); if (d < from || d >= bd || (off === beside && t.wall(px + w.ox, pz + w.oz, 3) < k.hx + 1.1)) continue; const y = w.height(px, pz); if (y < -0.1) continue; let free = true; for (const f of [-k.hz + k.hx, 0, k.hz - k.hx, ...(off === beside ? [k.hz + 2, k.hz + 4, k.hz + 6] : [])]) { const p = { x: px + ux * f, y, z: pz + uz * f }, a = p.x, b = p.z; w.collide(p, k.hx + 0.2, 1.4); if (Math.hypot(p.x - a, p.z - b) > 0.02) { free = false; break; } } if (!free || m.cars.some(c => Math.hypot(c.x - px, c.z - pz) < 9)) continue; const o = t.roadAt(px + w.ox, pz + w.oz, e => e !== l && e.kind !== 'rail'); if (o && o.d < o.line.w / 2 + k.hz) { if (d + 20 >= bd) continue; bd = d + 20; } else bd = d; /* not before the mouth of another street */ best = { x: px, z: pz, yaw: Math.atan2(-ux, -uz) }; } } }
  return best;
}
/** the next kind of vehicle comes to where I am */
export function callCar(m, kind) { const me = m.players[0], q = kerb(m, me.x, me.z, specOf({ kind }), 3.5); if (!q) return null; const mine = m.cars.filter(c => !c.ai && !c.seats.some(s => s !== null)); if (mine.length > 9) { const c = mine[0]; m.world.remove(c.obs); m.cars.splice(m.cars.indexOf(c), 1); } const c = putCar(m, q.x, q.z, q.yaw, kind); c.was = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; return c; }
export function startRoam(m) { const w = m.world, me = m.players[0]; me.x = w.start.x - w.ox; me.z = w.start.z - w.oz; me.y = w.groundAt(me.x, me.z, 1); me.yaw = me.face = w.start.yaw; me.weapons = [null, null]; me.medkits = me.walls = 0; for (const k of FLEET) callCar(m, k); }
/** the nearest free spot on a street to a point of the district, looking along it */
export function nearestStreet(town, x, z, far = 1600) {
  let best = null, bd = far; const [ci, cj] = town.chunkOf(x, z), R = Math.ceil(far / CHUNK); for (let r = 0; r <= R && (r - 1) * CHUNK < bd; r++) { const seen = new Set(); for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) === r) for (const l of town.linesIn(i, j)) seen.add(l);
    for (const l of seen) { if (l.kind === 'rail' || l.rise > 0.5 || l.w < 2.5) continue; for (let q = 0; q + 3 < l.pts.length; q += 2) { const ax = l.pts[q], az = l.pts[q + 1], bx = l.pts[q + 2] - ax, bz = l.pts[q + 3] - az, L = Math.hypot(bx, bz) || 1, f = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (L * L))), px = ax + bx * f, pz = az + bz * f, d = Math.hypot(px - x, pz - z); if (d < bd && town.within(px, pz) && town.ground(px, pz) > -0.2 && town.wall(px, pz, 2) > 0.8) { bd = d; best = { x: px, z: pz, yaw: Math.atan2(-bx, -bz) }; } } } }
  return best;
}
