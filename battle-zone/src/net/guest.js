import { stepPlayer, movePlane, breakWall, NO_INPUT } from '../sim/match.js'; import { ITEMS, WEAPONS } from '../sim/config.js'; import { stand, stepCar, carOf } from '../sim/cars.js'; import { DROP as CRATE } from '../sim/drops.js';
import { PLAYER, CAR, DROP, writePlayer, writeCar, blend, steady, merge, other, carry, pack, unpack } from './wire.js';
/** what this phone has shown already, before the host tells of it */
const MINE = new Set(['shot', 'empty', 'reload', 'load', 'switch', 'hop', 'land', 'chute', 'jump', 'lie', 'splash', 'skill', 'healstart', 'heal', 'step']), KEEP = 16, FAR = 8;
const S_PLAYER = steady(PLAYER), S_CAR = steady(CAR), S_DROP = steady(DROP), I = Object.fromEntries(PLAYER.map((f, i) => [f[0], i])), C = Object.fromEntries(CAR.map((f, i) => [f[0], i]));
/** This phone shows a match that another one works out. One's own person moves at once and is put right when the host answers; the others are shown a tenth of a second late, so that they glide.
 *  `send(message)` goes to the host. */
export class Guest {
  constructor(m, send) { this.m = m; this.send = send; m.guest = this; m.drive = m.sent = null; m.net = this; this.fresh(); this.seq = 0; this.open = []; this.box = []; this.clock = 0; this.late = 0.1; this.ask = 0; }
  fresh() { this.p = new Map(); this.c = new Map(); this.d = new Map(); this.shots = []; this.n = null; this.off = null; this.rt = 0; this.events = []; this.shown = new Map(); }
  /** another phone is the host now */
  again() { this.n = null; this.ask = 0; }
  stop() { this.m.guest = null; }
  /** nothing came for so long (seconds) */
  get silent() { return this.clock - (this.heard ?? this.clock); }
  get ready() { return this.n !== null; }
  receive(msg) {
    const m = this.m; if (m.guest !== this) return; this.heard = this.clock;
    if (msg.f) { const late = this.late; this.fresh(); this.late = late; const has = new Set((msg.l || []).map(l => l.id)); m.loot = m.loot.filter(l => has.has(l.id)); const w = new Set((msg.w || []).map(q => q.id)); for (const q of [...m.walls]) if (!w.has(q.id)) this.fell(q.id); } else if (this.n === null || msg.n !== this.n + 1) { if (this.clock >= this.ask) { this.ask = this.clock + 0.5; this.send({ f: 1 }); } return; } this.n = msg.n;
    merge(msg.p || [], this.p, PLAYER.length); merge(msg.c || [], this.c, CAR.length); merge(msg.d || [], this.d, DROP.length); this.shots.push({ T: msg.T, p: new Map(this.p), c: new Map(this.c), d: new Map(this.d) }); if (this.shots.length > KEEP) this.shots.shift();
    const off = msg.T - this.clock; this.off = this.off === null || Math.abs(off - this.off) > 1 ? off : off > this.off ? off : this.off + (off - this.off) * 0.02;
    if (msg.l) { const has = new Set(m.loot.map(l => l.id)); for (const l of msg.l) if (!has.has(l.id) && Object.prototype.hasOwnProperty.call(ITEMS, l.item)) m.loot.push(l); } if (msg.lx) { const x = new Set(msg.lx); m.loot = m.loot.filter(l => !x.has(l.id)); }
    for (const w of msg.w || []) if (!m.walls.some(q => q.id === w.id)) { const obs = m.world.add({ type: 'box', x: w.x, z: w.z, hx: 1.5, hz: 0.18, y0: w.y0, y1: w.y1, rot: w.rot, kind: 'cover', hp: 400 }); m.walls.push({ obs, id: w.id, life: w.life }); } for (const id of msg.wx || []) this.fell(id);
    if (msg.z) m.zone = msg.z; if (msg.pl !== undefined) this.plane = { s: msg.pl, T: msg.T }; else if (msg.f) this.plane = null; if (msg.ph) m.phase = msg.ph; if (msg.wt !== undefined) m.winTeam = msg.wt; if (msg.wi !== undefined && msg.wi !== null) m.winner = other(m, msg.wi); if (msg.ni) m.nextId = msg.ni; if (msg.dn !== undefined) m.dropN = msg.dn;
    for (const e of msg.v || []) { const q = carry(m, e, false); if ([q.id, q.by].some(i => i != null && !m.players[i]) || (q.t === 'shot' && !Object.prototype.hasOwnProperty.call(WEAPONS, q.w)) || (q.t === 'kill' && q.w && !Object.prototype.hasOwnProperty.call(WEAPONS, q.w) && !/^(zone|car|fist)$/.test(q.w))) continue; if (q.id === 0 && MINE.has(q.t)) continue; this.events.push([msg.T, q]); } this.right(msg.a?.[m.me] ?? -1, msg.T);
  }
  fell(id) { const w = this.m.walls.find(q => q.id === id); if (!w) return; const ev = this.m.events; this.m.events = []; breakWall(this.m, w); this.m.events = ev; }
  /** start again from what the host says of me, and do once more what he has not seen yet */
  right(ack, T) {
    const m = this.m, me = m.players[0], row = this.p.get(m.me); if (!row) return; this.open = this.open.filter(([s]) => s > ack); if (this.open.length > 120) this.open.splice(0, this.open.length - 120);
    const x = me.x, y = me.y, z = me.z, dt = 1 / 60, now = this.clock + this.off, n = this.open.length, shift = now - (T + n * dt), kept = m.events, yaw = me.yaw, pitch = me.pitch, first = !this.began; this.began = true; m.events = []; m.replay = true; const mine = this.myCar(), cx = mine && [mine.x, mine.y, mine.z];
    this.seats(); PLAYER.forEach(([k], i) => writePlayer(m, me, k, row[i], shift)); const car = this.myCar(); if (car) CAR.forEach(([k], i) => writeCar(m, car, k, this.c.get(car.id)[i])), stand(m, car);
    if (this.plane) { m.plane.s = this.plane.s + (T - this.plane.T) * m.plane.speed; movePlane(m, 0); } this.open.forEach(([, inp], i) => { m.time = now - (n - 1 - i) * dt; this.own(inp, dt); }); m.replay = false; m.events = kept; m.time = now; if (n && me.alive) { me.yaw = yaw; me.pitch = pitch; }
    const fix = (o, a, b, c) => { const was = o.off || { x: 0, y: 0, z: 0 }, q = { x: a + was.x - o.x, y: b + was.y - o.y, z: c + was.z - o.z }; o.off = first || Math.hypot(q.x, q.y, q.z) > 4 || (o === me && me.state === 'plane') ? null : q; if (o.was) { o.was.x += o.x - a; o.was.y += o.y - b; o.was.z += o.z - c; } };
    if (me.state === 'car') { me.off = null; if (car && car === mine) fix(car, ...cx); } else fix(me, x, y, z);
  }
  myCar() { const c = this.m.cars.find(q => q.seats[0] === 0); return c && this.c.has(c.id) ? c : null; }
  /** who sits where is never late, so that nobody sits in a car that has gone */
  seats() { for (const c of this.m.cars) { const row = this.c.get(c.id); if (row) { writeCar(this.m, c, 'sat', row[C.sat]); c.dead = row[C.dead]; } } }
  own(inp, dt) { const m = this.m, me = m.players[0]; if (m.plane && m.plane.s < m.plane.to) movePlane(m, dt); if (!me.alive) return; stepPlayer(m, me, inp, dt); const car = this.myCar(); if (car) stepCar(m, car, dt); }
  step(dt, input) {
    const m = this.m; m.events = []; this.clock += dt; const inp = unpack(pack(input)); this.seq++; if (this.ready) { this.open.push([this.seq, inp]); this.box.push(pack(input)); } if (this.box.length >= 3) { this.send({ q: this.seq - this.box.length + 1, r: +this.rt.toFixed(3), i: this.box }); this.box = []; }
    if (!this.ready) { if (this.off !== null) m.time += dt; if (this.clock >= this.ask) { this.ask = this.clock + 0.5; this.send({ f: 1 }); } return m.events; }
    m.time = this.clock + this.off; const last = this.shots.at(-1).T, want = m.time - this.late; if (want > last + 0.05) this.late = Math.min(0.45, this.late + dt * 0.5); else this.late = Math.max(0.1, this.late - dt * 0.005); this.rt = Math.max(this.rt, Math.min(want, last)); this.others(); this.own(inp, dt);
    for (const o of [m.players[0], this.myCar()]) if (o?.off) { const k = Math.exp(-dt * 9); o.off.x *= k; o.off.y *= k; o.off.z *= k; if (Math.hypot(o.off.x, o.off.y, o.off.z) < 0.002) o.off = null; }
    for (const w of m.walls) w.life -= dt; const out = m.events; while (this.events.length && this.events[0][0] <= Math.max(this.rt, last - 0.3)) out.push(this.events.shift()[1]); return (m.events = out);
  }
  others() {
    const m = this.m, H = this.shots; let i = H.length - 1; while (i > 0 && H[i].T > this.rt) i--; const a = H[i], b = H[Math.min(H.length - 1, i + 1)], k = b === a ? 0 : Math.max(0, Math.min(1, (this.rt - a.T) / (b.T - a.T))), shift = m.time - this.rt, new_ = this.shown.get('at') !== a; this.shown.set('at', a); if (new_) this.seats(); const mine = this.myCar();
    for (const [id, row] of a.c) { const c = m.cars.find(q => q.id === id), next = b.c.get(id) || row; if (!c || c === mine) continue; if (new_ && this.shown.get(c) !== row) for (const [n, j] of S_CAR) if (n !== 'sat' && n !== 'dead') writeCar(m, c, n, row[j]); if (this.shown.get(c) !== row || next !== row) { const jump = Math.hypot(next[0] - row[0], next[2] - row[2]) > FAR; blend(CAR, row, jump ? row : next, k, (n, v) => { c[n] = v; }); stand(m, c); } this.shown.set(c, row); c.off = null; }
    for (const [id, row] of a.p) {
      const p = m.players[other(m, id)], next = b.p.get(id) || row; if (!p || p.id === 0) continue; if (this.shown.get(p) !== row) { for (const [n, j] of S_PLAYER) writePlayer(m, p, n, row[j], shift); this.shown.set(p, row); } const jump = Math.hypot(next[I.x] - row[I.x], next[I.z] - row[I.z]) > FAR; blend(PLAYER, row, jump ? row : next, k, (n, v) => { p[n] = v; }); p.state = row[I.state]; const c = m.cars.find(q => q.seats.includes(p.id)); if (c) { p.state = 'car'; } else if (p.state === 'car') p.state = 'ground';
    }
    for (const c of m.cars) if (c !== mine && c.seats.some(s => s !== null)) stand(m, c);
    for (const [id, row] of a.d) { let d = m.drops.find(q => q.id === id); if (!d) m.drops.push((d = { id })); for (const [n, j] of S_DROP) d[n] = row[j]; blend(DROP, row, b.d.get(id) || row, k, (n, v) => { d[n] = v; }); for (const n of ['dx', 'dz', 'landT']) d[n] = row[DROP.findIndex(f => f[0] === n)]; d.landT += shift; if (d.landed && !d.obs) { d.obs = m.world.add({ type: 'box', x: d.x, z: d.z, hx: CRATE.r, hz: CRATE.r, y0: d.y - 1, y1: d.y + CRATE.h, rot: d.yaw, kind: 'crate' }); } }
  }
}
