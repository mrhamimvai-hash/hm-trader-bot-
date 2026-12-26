import { WEAPONS } from '../sim/config.js';
/** What goes over the line between the phones of one match. One phone (the host) works the match out; it sends the others what has changed since its last message.
 *  On the line everybody has his number from the list of the room; in his own phone each one is number 0, see `createMatch({ me })`. */
const r = (v, k) => (typeof v === 'number' ? Math.round(v * k) / k : v ?? null);
const gun = g => (g ? [g.id, g.mag, g.reserve].join() : null), ungun = s => { if (!s) return null; const [id, mag, reserve] = String(s).split(','); if (!Object.prototype.hasOwnProperty.call(WEAPONS, id)) return null; return { id, mag: +mag, reserve: +reserve }; };
/** [name, how fine]; `time` fields are moments of the host's clock */
const N = (k, ...names) => names.map(n => [n, k]);
export const PLAYER = [...N(1000, 'x', 'y', 'z', 'yaw', 'pitch', 'face', 'lay'), ...N(100, 'vx', 'vy', 'vz', 'lie'), ...N(10, 'hp', 'armor', 'dealt'), ...N(1, 'state', 'alive', 'down', 'crouch', 'prone', 'ads', 'grounded', 'swim', 'cur', 'last', 'medkits', 'walls', 'kills', 'place', 'inZone', 'downW', 'g0', 'g1'), ...N(1000, 'reloadT', 'reloadN', 'healT', 'helpT', 'lastShot', 'lastHit', 'landT', 'wallT'), ...N(1, 'helpId', 'hitBy', 'downBy', 'climb'), ...N(1000, 'skillT', 'skillCd', 'fireCd', 'heat', 'trigger')];
const MINE = PLAYER.findIndex(f => f[0] === 'skillT'); // what comes after is only needed to foretell oneself
export const CAR = [...N(1000, 'x', 'y', 'z', 'yaw', 'pitch', 'roll', 'v', 'turn'), ...N(1, 'hp', 'dead', 'swim', 'sat', 'gas', 'steer', 'brake')], DROP = [...N(100, 'x', 'z', 'y', 'yaw', 's', 'dx', 'dz', 'landT'), ...N(1, 'away', 'landed', 'opened')];
const LERP = { x: 1, y: 1, z: 1, vx: 1, vy: 1, vz: 1, pitch: 1, lie: 1, roll: 1, v: 1, turn: 1, s: 1, yaw: 2, face: 2, lay: 2 }, TIMES = new Set(['lastShot', 'lastHit', 'landT', 'wallT']), IDS = new Set(['helpId', 'hitBy', 'downBy']);
/** the number on the line of somebody's number here, and back: it is the same change */
export const other = (m, i) => (i === null || i === undefined ? null : i === 0 ? m.me : i === m.me ? 0 : i);

export function readPlayer(m, p) {
  return PLAYER.map(([n, k], i) => { if (i >= MINE && p.isBot) return null; if (n === 'g0' || n === 'g1') return gun(p.weapons[+n[1]]); if (n === 'climb') { const v = p.vault; return v ? JSON.stringify([v.t, v.y, v.from.x, v.from.y, v.from.z, v.sill.x, v.sill.z, v.to.x, v.to.y, v.to.z, v.dir.x, v.dir.z].map(q => r(q, 1000))) : null; } return IDS.has(n) ? other(m, p[n]) : r(p[n], k); });
}
/** put one thing that came over the line into a person; `shift` turns the clock of the host into the clock here */
export function writePlayer(m, p, n, v, shift = 0) {
  if (n === 'g0' || n === 'g1') { const i = +n[1], g = ungun(v); if (g && p.weapons[i]?.id === g.id) Object.assign(p.weapons[i], g); else p.weapons[i] = g; }
  else if (n === 'climb') { if (!v) p.vault = null; else { const a = JSON.parse(v); p.vault = { t: a[0], y: a[1], from: { x: a[2], y: a[3], z: a[4] }, sill: { x: a[5], z: a[6] }, to: { x: a[7], y: a[8], z: a[9] }, dir: { x: a[10], z: a[11] } }; } }
  else if (IDS.has(n)) p[n] = other(m, v); else if (v === null && n !== 'downW') return; else p[n] = TIMES.has(n) ? v + shift : v;
}
export const readCar = (m, c) => CAR.map(([n, k]) => (n === 'sat' ? c.seats.map(i => other(m, i) ?? '').join() : n === 'gas' ? r(c.inp?.mz ?? null, 100) : n === 'steer' ? r(c.inp?.mx ?? null, 100) : n === 'brake' ? !!c.inp?.brake : r(c[n], k)));
export function writeCar(m, c, n, v) {
  if (n === 'sat') c.seats = v.split(',').map(q => (q === '' ? null : other(m, +q))); else if (n === 'gas') c.inp = v === null ? null : { ...(c.inp || { mx: 0, brake: false }), mz: v }; else if (n === 'steer') { if (c.inp) c.inp.mx = v || 0; } else if (n === 'brake') { if (c.inp) c.inp.brake = v; } else c[n] = v;
}
const readDrop = (m, d) => DROP.map(([n, k]) => r(d[n], k));

/** between two pictures: what can glide glides, the rest is as it was in the first */
export function blend(F, a, b, k, set) { for (let i = 0; i < F.length; i++) { const n = F[i][0], w = LERP[n], u = a[i], v = b[i]; if (!w) continue; if (u === null || v === null || w === undefined) { if (u !== null) set(n, u); continue; } set(n, w === 2 ? u + Math.atan2(Math.sin(v - u), Math.cos(v - u)) * k : u + (v - u) * k); } }
export const steady = F => F.map((f, i) => [f[0], i]).filter(([n]) => !LERP[n]);

/** only what is new: [id, place, value, place, value, ...] */
function changes(list, seen, get, id) { const out = []; for (const o of list) { const i = id(o), now = get(o), was = seen.get(i); if (!was) out.push([i, ...now.flatMap((v, j) => [j, v])]); else { const d = [i]; for (let j = 0; j < now.length; j++) if (now[j] !== was[j]) d.push(j, now[j]); if (d.length > 1) out.push(d); } seen.set(i, now); } return out; }
export function merge(list, seen, size) { for (const [i, ...d] of list) { const row = seen.get(i) ? [...seen.get(i)] : new Array(size).fill(null); for (let j = 0; j < d.length; j += 2) row[d[j]] = d[j + 1]; seen.set(i, row); } }

const wallOut = w => ({ id: w.id, life: r(w.life, 10), x: r(w.obs.x, 1000), z: r(w.obs.z, 1000), y0: r(w.obs.y0, 100), y1: r(w.obs.y1, 100), rot: r(w.obs.rot, 1000) }), lootOut = l => ({ ...l, x: r(l.x, 100), y: r(l.y, 100), z: r(l.z, 100) });
const PEOPLE = ['id', 'by', 'who', 'winner'];
/** an event for the line, or from it */
export function carry(m, e, own = true) { const q = { ...e }; delete q.wall; for (const k of PEOPLE) if (typeof q[k] === 'number') q[k] = other(m, q[k]); if (own) for (const k in q) if (typeof q[k] === 'number') q[k] = r(q[k], 100); if (own && q.ends) q.ends = q.ends.map(p => ({ x: r(p.x, 10), y: r(p.y, 10), z: r(p.z, 10), on: p.on })); if (own && q.at) q.at = { x: r(q.at.x, 10), y: r(q.at.y, 10), z: r(q.at.z, 10) }; return q; }

/** keeps in mind what the others already know, and says the rest */
export class Writer {
  constructor(m) { this.m = m; this.p = new Map(); this.c = new Map(); this.d = new Map(); this.loot = new Set(); this.walls = new Set(); this.last = {}; }
  /** what is known already: two phones that made the same match know its loot */
  snap(events = []) {
    const m = this.m, out = { T: r(m.time, 1000) }, p = changes(m.players, this.p, q => readPlayer(m, q), q => other(m, q.id)), c = changes(m.cars, this.c, q => readCar(m, q), q => q.id), d = changes(m.drops, this.d, q => readDrop(m, q), q => q.id);
    if (p.length) out.p = p; if (c.length) out.c = c; if (d.length) out.d = d; if (events.length) out.v = events.map(e => carry(m, e));
    for (const [k, list, make] of [['l', m.loot, lootOut], ['w', m.walls, wallOut]]) { const seen = k === 'l' ? this.loot : this.walls, now = new Set(), add = []; for (const o of list) { now.add(o.id); if (!seen.has(o.id)) { seen.add(o.id); add.push(make(o)); } } const gone = []; for (const id of seen) if (!now.has(id)) { seen.delete(id); gone.push(id); } if (add.length) out[k] = add; if (gone.length) out[k + 'x'] = gone; }
    const z = m.zone && Object.fromEntries(Object.entries(m.zone).map(([k, v]) => [k, r(v, 100)])), head = { ph: m.phase, z, pl: m.plane && m.plane.s < m.plane.to ? r(m.plane.s, 100) : undefined, wt: m.winTeam, wi: m.winner === null ? null : other(m, m.winner), ni: m.nextId, dn: m.dropN }; for (const k in head) { const s = JSON.stringify(head[k]); if (s !== this.last[k]) { this.last[k] = s; if (head[k] !== undefined) out[k] = head[k]; } } return out;
  }
}

/** one step of the buttons, short, and exactly what the host will work with */
const BITS = ['fire', 'ads', 'crouch', 'prone', 'brake', 'jump', 'hop', 'pickup', 'reload', 'heal', 'wall', 'skill'];
export const pack = i => { let b = 0; BITS.forEach((n, k) => { if (i[n]) b |= 1 << k; }); const a = [Math.round((i.mx || 0) * 100), Math.round((i.mz || 0) * 100), Math.round((i.yaw || 0) * 1e4), Math.round((i.pitch || 0) * 1e4), b]; if (i.slot !== undefined) a.push(i.slot); return a; };
export const unpack = a => { const n = v => (Number.isFinite(v) ? v : 0), lim = v => Math.max(-1, Math.min(1, n(v) / 100)), i = { mx: lim(a[0]), mz: lim(a[1]), yaw: n(a[2]) / 1e4, pitch: n(a[3]) / 1e4 }; BITS.forEach((k, j) => { if (a[4] & (1 << j)) i[k] = true; }); if (a[5] === 0 || a[5] === 1) i.slot = a[5]; return i; };
