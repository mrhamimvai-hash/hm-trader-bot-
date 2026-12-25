import { putCar, rest, specOf } from './cars.js'; import { clamp } from './rng.js';
/** Cars that go their own way along the real streets, on the left as in Bangladesh. Only around the visitor: far behind him they vanish, ahead new ones come. */
const NEAR = 110, OUT = 260, SPEED = { trunk: 15, primary: 13, secondary: 11, tertiary: 9, unclassified: 7, residential: 5 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** a point `s` metres along a street for somebody who goes in direction d, on his left half */
export function lane(town, l, s, d) { s = clamp(s, 0, l.len); const p = l.pts, at = l.at; let i = 0; while (i + 2 < at.length && at[i + 1] < s) i++; const f = (s - at[i]) / (at[i + 1] - at[i] || 1), dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], L = Math.hypot(dx, dz) || 1, ux = (dx / L) * d, uz = (dz / L) * d, off = l.w > 4.2 ? l.w * 0.25 : 0; return { x: p[i * 2] + dx * f + uz * off, z: p[i * 2 + 1] + dz * f - ux * off, yaw: Math.atan2(-ux, -uz) }; }

export class Traffic {
  constructor(town, n = 10) { this.town = town; this.n = n; this.ends = new Map(); for (const l of town.lines) if (SPEED[l.kind]) for (const [x, z, d] of [[l.pts[0], l.pts[1], 1], [l.pts.at(-2), l.pts.at(-1), -1]]) { const k = this.key(x, z); this.ends.has(k) ? this.ends.get(k).push([l, d]) : this.ends.set(k, [[l, d]]); } }
  key(x, z) { return Math.round(x) * 200000 + Math.round(z); }
  /** where a car goes on when its street ends: another street that starts here, or one that passes; else it turns round */
  next(l, d, rnd) {
    const i = d > 0 ? l.pts.length - 2 : 0, x = l.pts[i], z = l.pts[i + 1], on = (this.ends.get(this.key(x, z)) || []).filter(e => e[0] !== l && e[0].w > 3.5); if (on.length) { const same = on.filter(e => e[0].name && e[0].name === l.name || e[0].kind === l.kind), of = same.length && rnd() < 0.7 ? same : on, [n, dir] = of[Math.floor(rnd() * of.length)]; return { line: n, s: dir > 0 ? 0 : n.len, d: dir }; }
    const q = this.town.roadAt(x, z, e => e !== l && SPEED[e.kind] && e.w > 3.5); if (q && q.d < 3 + q.line.w / 2) return { line: q.line, s: q.s, d: rnd() < 0.5 ? 1 : -1 }; return { line: l, s: d > 0 ? l.len : 0, d: -d };
  }
  spawn(m, first) {
    const w = m.world, me = m.players[0], X = me.x + w.ox, Z = me.z + w.oz, a = m.rnd() * 6.283, r = first ? 45 + m.rnd() * 190 : NEAR + m.rnd() * 110, q = this.town.linesIn(...this.town.chunkOf(X + Math.sin(a) * r, Z + Math.cos(a) * r)), of = [...q].filter(l => SPEED[l.kind] && l.len > 30), big = of.filter(l => l.w > 6), from = big.length ? big : of; if (!from.length) return;
    const l = from[Math.floor(m.rnd() * from.length)], s = m.rnd() * l.len, d = m.rnd() < 0.5 ? 1 : -1, p = lane(this.town, l, s, d), x = p.x - w.ox, z = p.z - w.oz, far = Math.hypot(x - me.x, z - me.z); if (far > OUT - 20 || far < (first ? 25 : NEAR) || !this.town.within(p.x, p.z) || m.cars.some(c => Math.hypot(c.x - x, c.z - z) < 14)) return;
    const c = putCar(m, x, z, p.yaw, m.rnd() < 0.72 ? 'pickup' : 'super'); c.was = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; c.ai = { line: l, s, d, v: SPEED[l.kind] * (0.8 + m.rnd() * 0.35) }; c.v = c.ai.v;
  }
  step(m, dt) {
    const w = m.world, me = m.players[0]; let n = 0; for (const c of [...m.cars]) { if (!c.ai) continue; if (c.seats[0] !== null) { c.ai = null; continue; } if (Math.hypot(c.x - me.x, c.z - me.z) > OUT) { w.remove(c.obs); m.cars.splice(m.cars.indexOf(c), 1); continue; } n++; this.drive(m, c, dt); }
    if (this.first !== m) { this.first = m; for (let i = 0; i < 60 && m.cars.filter(c => c.ai).length < this.n; i++) this.spawn(m, true); } else if (n < this.n) this.spawn(m, false);
  }
  drive(m, c, dt) {
    const w = m.world, a = c.ai, k = specOf(c), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), room = 5 + c.v * 0.9 + k.hz; let want = a.v; // brakes for whoever is ahead, slows down in bends
    const see = (x, z, r) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, e = Math.abs(dx * -fz + dz * fx); if (f > 0 && f < room + r && e < k.hx + 0.7 + Math.min(r, 1)) want = Math.min(want, Math.max(0, (f - r - k.hz - 1.6) * 0.8)); }; for (const p of m.players) if (p.state === 'ground') see(p.x, p.z, 0.4); for (const o of m.cars) if (o !== c) { if (o.ai && Math.cos(o.yaw - c.yaw) < -0.5) continue; see(o.x, o.z, specOf(o).hz); }
    const ahead = lane(this.town, a.line, a.s + a.d * (6 + c.v), a.d), bend = Math.abs(wrap(ahead.yaw - c.yaw)); want *= clamp(1.15 - bend * 0.8, 0.3, 1); c.v += clamp(want - c.v, -9 * dt, 3 * dt); if (c.v < 0.02) c.v = 0; c.inp = null; if (!c.v) { a.wait = (a.wait || 0) + dt; return; } a.wait = 0;
    a.s += a.d * c.v * dt; if (a.s < 0 || a.s > a.line.len) { const n = this.next(a.line, a.d, m.rnd); a.line = n.line; a.s = n.s; a.d = n.d; a.v = SPEED[n.line.kind] * (0.8 + m.rnd() * 0.35); }
    // steers for a point a little ahead of it on its lane
    const g = lane(this.town, a.line, a.s + a.d * (3 + c.v * 0.35), a.d), tx = g.x - w.ox - c.x, tz = g.z - w.oz - c.z, turn = clamp(wrap(Math.atan2(-tx, -tz) - c.yaw), -1, 1), yaw = clamp(turn * 3.2, -1.4, 1.4) * dt; c.yaw = wrap(c.yaw + yaw); c.turn += (-clamp(turn, -0.5, 0.5) - c.turn) * Math.min(1, dt * 6); c.x += -Math.sin(c.yaw) * c.v * dt; c.z += -Math.cos(c.yaw) * c.v * dt; const off = lane(this.town, a.line, a.s, a.d), ex = off.x - w.ox - c.x, ez = off.z - w.oz - c.z, e = Math.hypot(ex, ez); if (e > 2.5) { const q = Math.min(1, dt * 1.5); c.x += ex * q; c.z += ez * q; } // never far from its street
    rest(m, c);
  }
}
