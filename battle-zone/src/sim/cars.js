import { clamp } from './rng.js';
/** x, y, z of a vehicle is the ground under its middle; the front points along -z when yaw = 0.
 *  hp; top speed on roads, on grass, backwards and in water (m/s); gas: pull; hx, hz, top: half width, half length, height that stops bullets;
 *  base, tr: from the middle to the axles and to the wheels; seats: [right, height, back], the first one drives; dry: how deep it can wade */
export const KINDS = {
  jeep: { name: 'জিপ', hp: 900, max: 19, rough: 15, back: 6, wet: 3, gas: 7.5, hx: 0.95, hz: 2.05, top: 1.15, base: 1.35, tr: 0.74, seats: [[0.4, 0.6, 0.1], [-0.4, 0.6, 0.1], [0.4, 0.66, 1.0], [-0.4, 0.66, 1.0]] },
  pickup: { name: 'পিকআপ', hp: 1100, max: 21, rough: 13, back: 6, wet: 3, gas: 6.8, hx: 0.97, hz: 2.6, top: 1.2, base: 1.61, tr: 0.77, seats: [[0.4, 0.5, 0.12], [-0.4, 0.5, 0.12], [0.45, 0.62, 1.5], [-0.45, 0.62, 2.1]] },
  super: { name: 'স্পোর্টস কার', hp: 650, max: 31, rough: 11, back: 8, wet: 1.5, gas: 13, hx: 1.0, hz: 2.25, top: 0.8, base: 1.4, tr: 0.82, seats: [[0.38, 0, 0.12], [-0.38, 0, 0.12]] },
  bike: { name: 'বাইক', hp: 420, max: 25, rough: 17, back: 3, wet: 2, gas: 11, hx: 0.36, hz: 1.0, top: 0.7, base: 0.68, tr: 0.2, seats: [[0, 0.6, 0.22], [0, 0.7, 0.66]] },
  amphi: { name: 'উভচর গাড়ি', hp: 1400, max: 15, rough: 13, back: 5, wet: 8, gas: 6, float: -0.62, hx: 1.2, hz: 2.55, top: 1.5, base: 1.5, tr: 1.02, seats: [[0.45, 0.88, -0.12], [-0.45, 0.88, -0.12], [0.6, 0.88, 0.7], [-0.6, 0.88, 0.7]] },
  // only seen in the traffic, with their own people; nobody gets in, so there is no free seat
  rickshaw: { name: 'রিকশা', slow: 4, hp: 200, max: 4, rough: 2, back: 1, wet: 1, gas: 2, hx: 0.55, hz: 1.28, top: 1.7, base: 0.9, tr: 0.4, seats: [] },
  auto: { name: 'অটো', slow: 7, hp: 300, max: 7, rough: 4, back: 2, wet: 1, gas: 3, hx: 0.69, hz: 1.55, top: 1.7, base: 1.1, tr: 0.46, seats: [] },
};
export const specOf = c => KINDS[c.kind];

/** a point given in the jeep's own directions (right, up, back) -> world */
export function carPoint(c, lx, ly, lz) {
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  const x = lx * cr - ly * sr, y1 = lx * sr + ly * cr, y = y1 * cp - lz * sp, z = y1 * sp + lz * cp; return { x: c.x + x * cy + z * sy, y: c.y + y, z: c.z - x * sy + z * cy };
}
function settle(m, c) { // stand on the ground with all wheels, or float
  const w = m.world, k = specOf(c), s = Math.sin(c.yaw), q = Math.cos(c.yaw), h = (r, b) => Math.max(k.float ?? -1, w.floor(c.x + r * q + b * s, c.z - r * s + b * q, c.y)), fl = h(-k.tr, -k.base), fr = h(k.tr, -k.base), bl = h(-k.tr, k.base), br = h(k.tr, k.base);
  c.y = (fl + fr + bl + br) / 4; c.pitch = Math.atan2(fl + fr - bl - br, 4 * k.base); c.roll = c.kind === 'bike' ? 0 : Math.atan2(fr + br - fl - bl, 4 * k.tr); c.swim = k.float !== undefined && w.floor(c.x, c.z, c.y) < k.float;
}
function solid(m, c) { const k = specOf(c), t = k.hz * Math.abs(Math.sin(c.pitch)); c.obs = m.world.add({ type: 'box', x: c.x, z: c.z, hx: k.hx, hz: k.hz, y0: c.y - t, y1: c.y + k.top, rot: c.yaw, kind: 'car', car: c }); }
export function putCar(m, x, z, yaw, kind = 'jeep') { const k = KINDS[kind], c = { id: m.nextId++, kind, x, z, y: m.world.height(x, z), yaw, pitch: 0, roll: 0, v: 0, turn: 0, hp: k.hp, seats: k.seats.map(() => null), inp: null, dead: false }; settle(m, c); solid(m, c); m.cars.push(c); return c; }
/** a vehicle whose place came over the line: solid there, with its people */
export function stand(m, c) { m.world.remove(c.obs); solid(m, c); seat(m, c); }
/** a vehicle that was put somewhere stands there, solid and with whoever sits in it */
export function rest(m, c) { m.world.remove(c.obs); settle(m, c); solid(m, c); seat(m, c); }
const FLEET = ['jeep', 'bike', 'super', 'amphi', 'pickup'];
/** all kinds wait beside the roads */
export function placeCars(m) {
  const w = m.world; w.parking?.forEach((p, i) => putCar(m, p.x, p.z, p.yaw + ((i * 7) % 3 - 1) * 0.08, FLEET[i % FLEET.length]));
  for (const [a, b] of w.roads) for (const t of [0.42, 0.5, 0.36, 0.58]) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), bend = Math.sin(t * Math.PI) * 14 * Math.sin(a.x + b.z), x = a.x + dx * t - (dz / l) * bend, z = a.z + dz * t + (dx / l) * bend, q = { x, y: w.height(x, z), z }; if (q.y < 1) continue; w.collide(q, 2.7, 1.4); if (q.x !== x || q.z !== z || m.cars.some(c => Math.hypot(c.x - x, c.z - z) < 25)) continue; putCar(m, x, z, Math.atan2(-dx, -dz) + Math.sin(a.x * 3 + b.z) * 0.3, FLEET[m.cars.length % FLEET.length]); break;
  }
}
export const carOf = (m, p) => (p.state === 'car' ? m.cars.find(c => c.seats.includes(p.id)) : null);
/** the closest jeep somebody could get into */
export function carNear(m, p, r = 1.5) { let best = null, bd = r; for (const c of m.cars) { if (c.dead || Math.abs(c.y - p.y) > 2 || !c.seats.includes(null)) continue; if (c.seats.some(i => i !== null && m.players[i].team !== p.team)) continue; const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.yaw), q = Math.cos(c.yaw), k = specOf(c), d = Math.hypot(Math.max(0, Math.abs(dx * q - dz * s) - k.hx), Math.max(0, Math.abs(dx * s + dz * q) - k.hz)); if (d < bd) { bd = d; best = c; } } return best; }
export function enter(m, p, c) { const i = c.seats.indexOf(null); if (i < 0) return false; c.seats[i] = p.id; p.state = 'car'; p.reloadT = p.healT = 0; p.ads = false; p.crouch = true; seat(m, c); m.events.push({ t: 'enter', id: p.id, car: c.id }); return true; }
export function leave(m, p) {
  const c = carOf(m, p); if (!c) return; const i = c.seats.indexOf(p.id), k = specOf(c), at0 = k.seats[i], side = at0[0] < 0 ? -1 : 1, out = k.hx + 0.55; c.seats[i] = null; if (i === 0) c.inp = null; let best = null, bd = 1e9;
  for (const [x, z] of [[side * out, at0[2]], [-side * out, at0[2]], [0, k.hz + 0.65], [0, -k.hz - 0.65]]) { const q = carPoint(c, x, 0, z), at = { ...q, y: c.y }; m.world.collide(at, 0.35, 1.7); const d = Math.hypot(at.x - q.x, at.z - q.z); if (d < bd - 0.05) { bd = d; best = at; } }
  p.x = best.x; p.z = best.z; p.y = Math.max(-1.15, m.world.groundAt(best.x, best.z, c.y + 0.3)); p.state = 'ground'; p.grounded = true; p.crouch = false; p.vx = p.vy = p.vz = 0; m.events.push({ t: 'leave', id: p.id, car: c.id });
}
function seat(m, c) { c.seats.forEach((id, i) => { if (id === null) return; const p = m.players[id], q = carPoint(c, ...specOf(c).seats[i]); p.x = q.x; p.y = q.y; p.z = q.z; p.vx = -Math.sin(c.yaw) * c.v; p.vz = -Math.cos(c.yaw) * c.v; p.vy = 0; p.grounded = true; p.crouch = true; }); }
export function hurtCar(m, c, dmg, by) {
  if (c.dead) return; c.hp -= dmg; if (by) c.by = by.id; if (c.hp > 0) return; c.dead = true; c.hp = 0; c.v = 0; c.inp = null; const who = c.by == null ? null : m.players[c.by], inside = c.seats.filter(i => i !== null).map(i => m.players[i]);
  m.events.push({ t: 'boom', x: c.x, y: c.y, z: c.z, car: c.id }); for (const p of inside) { leave(m, p); m.damage(p, 130, who, 'car'); }
  for (const p of m.players) if (p.alive && !inside.includes(p) && p.state !== 'plane') { const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (d < 7) m.damage(p, 150 * (1 - d / 8), who, 'car'); }
}
export function stepCars(m, dt) { for (const c of m.cars) if (!c.ai) stepCar(m, c, dt); } // the others go their own way: traffic.js
export function stepCar(m, c, dt) {
  if (c.dead || (!c.inp && Math.abs(c.v) < 0.05)) { c.v = 0; if (!c.dead) seat(m, c); return; }
  const w = m.world, k = specOf(c), i = c.inp || { mx: 0, mz: 0, brake: false }, ocean = w.floor(c.x, c.z, c.y) < -0.3, top = ocean ? k.wet : w.roadDist(c.x, c.z) < 4 ? k.max : k.rough; w.remove(c.obs);
  const gas = i.brake ? 0 : i.mz; if (gas) c.v += gas * (gas * c.v < 0 ? 16 : k.gas * (ocean ? 0.6 : 1)) * dt; else c.v -= clamp(c.v, -2.5 * dt, 2.5 * dt); if (i.brake) c.v -= clamp(c.v, -17 * dt, 17 * dt);
  c.v -= Math.sin(c.pitch) * 5 * dt; if (c.v > top) c.v = Math.max(top, c.v - (12 + (c.v - top) * 3) * dt); c.v = Math.max(c.v, -k.back); if (!c.inp) c.v -= clamp(c.v, -5 * dt, 5 * dt);
  c.turn += (i.mx * 0.6 / (1 + Math.abs(c.v) * 0.075) - c.turn) * Math.min(1, dt * 7); c.yaw -= clamp((c.v * Math.tan(c.turn)) / (2 * k.base), -1.9, 1.9) * dt;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); c.x += fx * c.v * dt; c.z += fz * c.v * dt; if (w.keep(c, w.rules.cars)) c.v *= 1 - dt * 3;
  let px = 0, pz = 0; const R = Math.max(0.5, k.hx), nose = k.hz - R; for (const s of [nose, -nose]) { const a = { x: c.x + fx * s, y: c.y, z: c.z + fz * s }, ax = a.x, az = a.z; w.collide(a, R, 1.4); const dx = a.x - ax, dz = a.z - az; if (dx || dz) { px += dx; pz += dz; c.x += dx; c.z += dz; c.yaw -= ((dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) * s) * 0.25; } }
  const P = Math.hypot(px, pz); if (P > 1e-4) { const head = -((px * fx + pz * fz) / P) * Math.sign(c.v), V = Math.abs(c.v); if (head > 0.25) { if (V > 5) { m.events.push({ t: 'crash', x: c.x, y: c.y + 0.6, z: c.z, v: V * head }); c.hurt = (V - 4) * 14 * head; } c.v *= head > 0.7 ? -0.12 : 1 - head * 0.8; } }
  settle(m, c); solid(m, c); seat(m, c); const driver = c.seats[0] === null ? null : m.players[c.seats[0]];
  if (Math.abs(c.v) > 4 && !m.guest) for (const p of m.players) { if (!p.alive || p.state !== 'ground' || (driver && p.team === driver.team) || m.time - (p.ranT ?? -9) < 0.8 || Math.abs(p.y - c.y) > 1.5) continue; const dx = p.x - c.x, dz = p.z - c.z, r = dx * -fz + dz * fx, f = dx * fx + dz * fz; if (Math.abs(r) < k.hx + 0.3 && Math.abs(f) < k.hz + 0.35) { p.ranT = m.time; m.damage(p, Math.abs(c.v) * 11, driver, 'car', false, { x: p.x, y: p.y + 1, z: p.z }); c.v *= 0.82; } }
  if (c.hurt) { const h = c.hurt; c.hurt = 0; m.hurtCar(c, h, null); }
}
