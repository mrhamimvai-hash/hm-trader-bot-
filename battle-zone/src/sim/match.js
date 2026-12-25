import { stages } from './reload.js'; import { createWorld } from './world.js';
import { rng, clamp } from './rng.js';
import { WEAPONS, CHARS, BOT_NAMES, MAX_HP, HEAL_TIME, HEAL_HP, WALL_HP, WALL_LIFE } from './config.js';
import { botInput } from './bots.js';
import { placeCars, putCar, stepCars, carNear, carOf, enter, leave, hurtCar } from './cars.js';
import { startRoam } from './roam.js'; import { Traffic } from './traffic.js'; import { Folk } from './folk.js';
import { stepDrops, callDrop, dropNear, openDrop } from './drops.js';

export const NO_INPUT = Object.freeze({ mx: 0, mz: 0 });
const GRAVITY = 20, JUMP = 7, RADIUS = 0.35, BODY = 1.7, PLANE_Y = 175, VAULT = 0.62;
export const HELP_TIME = 4;

export const eyeH = p => (p.down ? 0.6 : p.prone ? 0.42 : p.crouch ? 1.05 : 1.5);
export const headH = p => (p.swim ? 1.31 : p.down ? 0.6 : p.prone ? 0.36 : p.crouch ? 1.15 : 1.62);
const LIE = 0.42, LYING = [[0.12, 0.24], [-0.18, 0.22], [-0.48, 0.19], [-0.78, 0.16], [-1.06, 0.15]]; // seconds to lie down; how far along the body, how thick
/** where the head of a person is: in front of the feet of somebody who lies down */
/** a swimmer lies on the water while he moves and stands in it while he waits */
const afloat = p => !!p.swim && Math.hypot(p.vx, p.vz) > 0.8;
const headAt = p => { const l = p.prone ? 0.46 : afloat(p) ? 0.5 : 0; return { x: p.x - Math.sin(p.lay) * l, z: p.z - Math.cos(p.lay) * l }; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const forward = (yaw, pitch) => { const c = Math.cos(pitch); return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c }; };
/** both guns on the back, empty hands */
export const BACK = 2;
export const weaponOf = p => WEAPONS[p.weapons[p.cur]?.id || 'fist'];

/** third-person camera behind the right shoulder; shared by the shooting rules and the renderer */
export function cameraOf(m, p, yaw = p.yaw, pitch = p.pitch, ads = p.ads) {
  const f = forward(yaw, pitch), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const px = p.x, py = p.y + (p.prone ? 0.78 : eyeH(p) + 0.15), pz = p.z, side = ads ? 0.48 : 0.56, back = ads ? 1.7 : 3.15;
  if (ads && weaponOf(p).scope) return { x: px, y: py, z: pz, d: 0, f }; // through a scope one looks from the gun itself, not from behind the shoulder
  let vx = rx * side - f.x * back, vy = -f.y * back + 0.12, vz = rz * side - f.z * back;
  const L = Math.hypot(vx, vy, vz); vx /= L; vy /= L; vz /= L;
  const h = m.world.raycast(px, py, pz, vx, vy, vz, L + 0.25), d = Math.max(0.25, Math.min(L, h.t - 0.25));
  return { x: px + vx * d, y: py + vy * d, z: pz + vz * d, d, f };
}
/** the yaw and pitch that put the crosshair on somebody */
export function aimPoint(m, a, b, part = 'chest') {
  const q = part === 'head' ? headAt(b) : b; let yaw = Math.atan2(a.x - q.x, a.z - q.z), pitch = 0; const ty = b.y + (part === 'head' ? headH(b) : b.prone ? 0.2 : b.swim ? 1.05 : eyeH(b) - 0.4);
  for (let i = 0; i < 6; i++) { const c = cameraOf(m, a, yaw, pitch, true), dx = q.x - c.x, dy = ty - c.y, dz = q.z - c.z; yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(dy, Math.hypot(dx, dz)); }
  return { yaw, pitch };
}

export function createMatch({ mode = 'br', seed = 1, map = 7, bots = 9, char = 'neel', name = 'তুমি', squad = 1, traffic = 10, slow = 0, folk = 0, people, me = 0, world: had } = {}) {
  people ||= [{ name, char }]; const world = had?.clear() || createWorld(map), rnd = rng(seed + 101), m = { mode, seed, world, rnd, time: 0, players: [], loot: [], walls: [], cars: [], folk: [], drops: [], dropN: 0, squad, me, events: [], phase: 'live', winner: null, nextId: 1000 };
  m.damage = (...a) => damage(m, ...a); m.hurtCar = (...a) => m.guest || hurtCar(m, ...a);
  const ids = Object.keys(CHARS), names = [...BOT_NAMES].sort(() => rnd() - 0.5);
  if (mode === 'training') bots = 8; if (mode === 'roam') { bots = 0; squad = 1; m.damage = m.hurtCar = () => {}; } // nobody fights there
  for (let i = 0; i <= bots; i++) m.players.push({
    id: i, team: Math.floor(i / squad), down: false, helpId: null, helpT: 0, name: people[i]?.name ?? names[(i - 1) % names.length], isBot: !people[i], char: people[i] ? people[i].char : rnd.pick(ids), ...(people[i]?.skin && { skin: people[i].skin }),
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, hp: MAX_HP, armor: 0, alive: true, state: 'ground', crouch: false, prone: false, lie: 0, lay: 0, vault: null, ads: false, grounded: true,
    weapons: [null, null], cur: 0, medkits: 1, walls: 2, kills: 0, dealt: 0, place: 0,
    skillT: 0, skillCd: 0, reloadT: 0, reloadN: 1, healT: 0, fireCd: 0, heat: 0, lastHit: -99, lastShot: -99, trigger: false,
  });
  if (mode === 'br') {
    m.phase = 'plane';
    const A = world.rules.air, a = rnd() * Math.PI * 2, off = rnd.range(-A.off, A.off), dx = Math.cos(a), dz = Math.sin(a);
    m.plane = { dx, dz, ox: -dz * off, oz: dx * off, s: A.from, from: A.from, to: A.to, auto: A.auto, speed: A.speed, x: 0, y: PLANE_Y, z: 0, yaw: Math.atan2(-dx, -dz) };
    movePlane(m, 0);
    for (const p of m.players) { p.state = 'plane'; p.yaw = m.plane.yaw; p.pitch = -0.25; follow(m, p); }
    placeCars(m);
    m.zone = { x: 0, z: 0, r: world.rules.r0, idx: 0, dps: 1, wait: world.rules.zones[0].wait, shrink: 0 }; planZone(m);
    for (const s of world.lootSpots) { const n = s.inside && rnd() < 0.4 ? 2 : 1; for (let i = 0; i < n; i++) dropLoot(m, rollItem(rnd), s.x + i * 0.7, s.z, { inside: s.inside }); }
  } else if (mode === 'training') {
    const f = world.field, me = m.players[0]; place(m, me, f.x, f.z + 16); me.medkits = 5; me.walls = 9;
    me.weapons = [{ id: 'ak', mag: 30, reserve: 999 }, { id: 'm7', mag: 20, reserve: 999 }]; m.free = true;
    ['m4', 'm14', 'ump', 'mp5', 'skorp', 'mp40', 'm1887', 'm10', 'm590'].forEach((g, i) => dropLoot(m, g, f.x + 2.6 + (i % 5) * 1.7, f.z + 14 - Math.floor(i / 5) * 2)); callDrop(m, f.x - 9, f.z + 8); dropLoot(m, 'vest', f.x - 3, f.z + 14); ['jeep', 'bike', 'super', 'pickup', 'amphi'].forEach((k, i) => putCar(m, f.x + 8 + i * 3.6, f.z + 15 + (i % 2) * 2, 0.35, k));
    m.players.slice(1).forEach((b, i) => { b.idle = true; b.name = `টার্গেট ${i + 1}`; b.home = { x: f.x - 10.5 + i * 3, z: f.z + (i % 2 ? -14 : -2) }; b.sway = i % 3 === 2; place(m, b, b.home.x, b.home.z); b.yaw = Math.PI; });
  } else if (mode === 'roam') { m.traffic = new Traffic(world.town, traffic, slow); m.crowd = new Folk(world.town, folk); startRoam(m); }
  else m.players.forEach((p, i) => place(m, p, i * 2, 0));
  if (me) { const [a, b] = [m.players[0], m.players[me]]; m.players[0] = b; m.players[me] = a; a.id = me; b.id = 0; } // every phone has its own player first; the net layer changes the two numbers back
  return m;
}
const place = (m, p, x, z) => { p.x = x; p.z = z; p.y = m.world.groundAt(x, z, m.world.height(x, z)); p.vx = p.vy = p.vz = 0; };
/** what lies about: 24 parts, more of the rifles and least of the M7 */
const GUNS = ['ak', 'ak', 'ak', 'ak', 'm4', 'm4', 'm4', 'm4', 'm14', 'm14', 'm14', 'm7', 'ump', 'ump', 'mp5', 'mp5', 'skorp', 'mp40', 'mp40', 'm1887', 'm10', 'm10', 'm590', 'm590'];
const rollItem = r => { const k = r(); return k < 0.48 ? GUNS[Math.floor(k / 0.02)] : k < 0.62 ? 'ammo' : k < 0.75 ? 'med' : k < 0.88 ? 'vest' : 'wall'; };
export function dropLoot(m, item, x, z, extra = {}) { const y = m.world.groundAt(x, z, m.world.height(x, z) + 0.3); m.loot.push({ id: m.nextId++, item, x, y, z, ...extra }); }

function planZone(m) {
  const ZONES = m.world.rules.zones, z = m.zone, n = ZONES[z.idx], a = m.rnd() * 6.283, d = Math.sqrt(m.rnd()) * Math.max(0, Math.min(z.r - n.r, m.world.rules.shift));
  z.nr = n.r; z.nx = z.x + Math.cos(a) * d; z.nz = z.z + Math.sin(a) * d;
}
function stepZone(m, dt) {
  const z = m.zone, ZONES = m.world.rules.zones; if (!z) return;
  if (z.wait > 0) { z.wait -= dt; if (z.wait <= 0) { z.shrink = ZONES[z.idx].shrink; z.sx = z.x; z.sz = z.z; z.sr = z.r; z.len = z.shrink; m.events.push({ t: 'zone', shrinking: true }); } }
  else if (z.shrink > 0) {
    z.shrink = Math.max(0, z.shrink - dt); const k = 1 - z.shrink / z.len;
    z.x = z.sx + (z.nx - z.sx) * k; z.z = z.sz + (z.nz - z.sz) * k; z.r = z.sr + (z.nr - z.sr) * k;
    if (z.shrink === 0) { z.dps = ZONES[z.idx].dps; if (z.idx < ZONES.length - 1) { z.idx++; z.wait = ZONES[z.idx].wait; planZone(m); m.events.push({ t: 'zone', shrinking: false }); } }
  }
  for (const p of m.players) if (p.alive && (p.state === 'ground' || p.state === 'car') && Math.hypot(p.x - z.x, p.z - z.z) > z.r) { p.inZone = false; damage(m, p, z.dps * dt, null, 'zone'); } else p.inZone = true;
}

export function movePlane(m, dt) { const q = m.plane; q.s += q.speed * dt; q.x = q.ox + q.dx * q.s; q.z = q.oz + q.dz * q.s; }
function follow(m, p) { p.x = m.plane.x; p.y = m.plane.y; p.z = m.plane.z; p.vx = p.vz = 0; }

/** advance the game by dt seconds; returns what happened (for sound, effects and the HUD) */
export function step(m, dt, input = NO_INPUT) {
  if (m.guest) return m.guest.step(dt, input); if (m.hold?.(dt)) return (m.events = []); m.events = []; m.time += dt;
  if (m.plane && m.plane.s < m.plane.to) movePlane(m, dt);
  if (m.mode === 'roam') input = { ...input, fire: false, ads: false, wall: false, heal: false, skill: false, reload: false, slot: undefined };
  for (const p of m.players) {
    if (!p.alive) { if (m.mode === 'training' && (p.deadT -= dt) <= 0) revive(m, p); continue; }
    if (p.id && !p.isBot && m.drive) { m.drive(p, dt); continue; } const inp = p.id === 0 ? input : p.idle ? swayInput(m, p) : botInput(m, p, dt);
    stepPlayer(m, p, inp, dt);
  }
  stepCars(m, dt); m.traffic?.step(m, dt); m.crowd?.step(m, dt); stepDrops(m, dt);
  if (m.phase === 'plane' && m.players.every(p => p.state !== 'plane')) m.phase = 'live';
  if (m.phase !== 'over') stepZone(m, dt);
  for (const w of [...m.walls]) if ((w.life -= dt) <= 0 || w.obs.hp <= 0) breakWall(m, w);
  m.sent?.(); return m.events;
}
const swayInput = (m, p) => (p.sway ? { mx: Math.sin(m.time * 1.3 + p.id) > 0 ? 0.35 : -0.35, mz: 0 } : NO_INPUT);
function revive(m, p) { p.alive = true; p.hp = MAX_HP; p.armor = 0; place(m, p, p.home.x, p.home.z); m.events.push({ t: 'revive', id: p.id }); }
export function breakWall(m, w) { m.walls.splice(m.walls.indexOf(w), 1); m.world.remove(w.obs); m.events.push({ t: 'wallgone', wall: w }); }

/** the window that a jump would go through now: in reach, and in the way one looks or runs */
export function windowNear(m, p, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw)) {
  let best = null, bd = 1.35 + Math.hypot(p.vx, p.vz) * 0.12; for (const h of m.world.houses) { if (!h.windows || Math.abs(h.x - p.x) > 24 || Math.abs(h.z - p.z) > 24) continue; for (const q of h.windows) { const x = p.x - q.x, z = p.z - q.z, d = x * q.nx + z * q.nz, off = Math.abs(x * q.nz - z * q.nx), far = Math.abs(d); if (far >= bd || off > q.w + 0.45 || q.y - p.y > 1.9 || q.y - p.y < 0.3 || (dx * q.nx + dz * q.nz) * -Math.sign(d) < 0.55) continue; best = q; bd = far; } } return best;
}
/** where a climb through a window comes down; null when something stands in the way there */
function landing(m, p, q) {
  const s = -Math.sign((p.x - q.x) * q.nx + (p.z - q.z) * q.nz) || 1, room = Math.max(0, q.w - 0.4), at = clamp((p.x - q.x) * q.nz - (p.z - q.z) * q.nx, -room, room);
  for (const along of [at, 0, -room, room]) for (const up of [-0.5, 0.35]) for (const d of [0.8, 0.62, 1.05]) { // the floor, or a crate that stands there
    const sill = { x: q.x + q.nz * along, z: q.z - q.nx * along }, x = sill.x + q.nx * s * d, z = sill.z + q.nz * s * d, y = m.world.groundAt(x, z, q.y + up), t = { x, z, y }; m.world.collide(t, RADIUS - 0.02, BODY); if (Math.hypot(t.x - x, t.z - z) < 0.03 && m.world.ceilingAt(x, z, y) > y + BODY) return { x, z, y, sill, dir: { x: q.nx * s, z: q.nz * s } };
  } return null;
}
function climb(m, p, dt) {
  const v = p.vault, k = (v.t = Math.min(1, v.t + dt / VAULT)), e = k * k * (3 - 2 * k), a = e < 0.5 ? e * 2 : e * 2 - 1, [f, g] = e < 0.5 ? [v.from, v.sill] : [v.sill, v.to]; p.x = f.x + (g.x - f.x) * a; p.z = f.z + (g.z - f.z) * a; const y0 = f.y ?? v.y, y1 = g.y ?? v.y; p.y = y0 + (y1 - y0) * (e < 0.5 ? 1 - (1 - a) ** 2 : a * a);
  p.vx = v.dir.x * 3; p.vz = v.dir.z * 3; p.vy = JUMP * (1 - 2 * k); p.crouch = p.ads = p.prone = false; if (k < 1) return; p.vault = null; p.y = v.to.y; p.vy = 0; p.grounded = true; m.events.push({ t: 'land', id: p.id });
}
/** the crosshair counts now, or a moment ago */
const aims = (m, p, inp) => !!inp.fire || (!!inp.ads && !weaponOf(p).melee) || m.time - p.lastShot < 1.6;
/** one step of one person. On the phone of a guest it only foretells what the host will answer: `m.guest` leaves out everything that changes others */
export function stepPlayer(m, p, inp, dt) {
  if (inp.yaw !== undefined) p.yaw = inp.yaw;
  if (inp.pitch !== undefined) p.pitch = clamp(inp.pitch, -1.35, 1.35);
  for (const k of ['skillCd', 'fireCd']) p[k] = Math.max(0, p[k] - dt);
  p.heat = Math.max(0, p.heat - dt * 2.2);
  if (p.state === 'plane') { follow(m, p); if (inp.jump || m.plane.s > m.plane.auto) { p.state = 'fall'; p.vy = -8; m.events.push({ t: 'jump', id: p.id }); } return; }

  let mx = inp.mx || 0, mz = inp.mz || 0; const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), wx = c * mx - s * mz, wz = -s * mx - c * mz;
  if (!p.isBot) p.face = p.state !== 'ground' || p.down || aims(m, p, inp) ? p.yaw : p.vault ? Math.atan2(-p.vault.dir.x, -p.vault.dir.z) : L > 0.1 && p.lie < 0.3 ? Math.atan2(-wx, -wz) : p.face ?? p.yaw; // one's own person: standing still, the look goes round and the body stays
  if (p.state !== 'ground' && p.state !== 'car') return fall(m, p, wx, wz, dt);

  if (p.down) return crawl(m, p, wx, wz, dt);
  if (p.vault) return climb(m, p, dt);
  // ---- actions
  if (inp.pickup && use(m, p)) inp = { ...inp, pickup: false };
  help(m, p, inp, dt); const car = carOf(m, p), driving = car?.seats[0] === p.id; if (car) inp = { ...inp, wall: false, crouch: true, ...(driving && { fire: false, ads: false }) }; if (driving) car.inp = { mx, mz, brake: !!(inp.brake || inp.jump) };
  const w = p.weapons[p.cur], spec = weaponOf(p);
  const bed = m.world.floor(p.x, p.z, p.y), swam = p.swim; p.swim = !car && p.y < -1 && bed < (swam ? -1.1 : -1.25); if (p.swim) { if (!swam) m.events.push({ t: 'splash', id: p.id }); if (L > 0.1) p.lay = Math.atan2(-wx, -wz); else if (!swam) p.lay = p.yaw; p.reloadT = 0; inp = { ...inp, jump: false, fire: false, ads: false, prone: false, crouch: false, wall: false, heal: false, reload: false }; } // both hands are needed in the water
  const up = p.prone; p.prone = !!inp.prone && !inp.jump && !car && p.helpId === null && (p.prone || p.grounded) && m.world.floor(p.x, p.z, p.y) > -0.4; if (up || p.prone || p.lie > 0.3) inp = { ...inp, jump: false };
  if (p.prone && !up) { p.lay = p.yaw; m.events.push({ t: 'lie', id: p.id }); } p.lie = clamp(p.lie + (p.prone ? dt : -dt * 1.25) / LIE, 0, 1); if (p.lie > 0 && p.lie < 1) inp = { ...inp, fire: false, ads: false };
  p.crouch = !!inp.crouch || p.prone || p.helpId !== null; p.ads = !!inp.ads && !spec.melee && p.reloadT <= 0;
  if (inp.slot !== undefined && p.weapons[inp.slot]) { p.last = inp.slot; p.cur = inp.slot === p.cur ? BACK : inp.slot; p.reloadT = 0; p.fireCd = Math.max(p.fireCd, 0.35); m.events.push({ t: 'switch', id: p.id }); return; }
  skill(m, p, inp, dt);
  if (inp.heal && !p.healT && p.medkits > 0 && p.hp < MAX_HP) { p.healT = HEAL_TIME; p.reloadT = 0; m.events.push({ t: 'healstart', id: p.id }); }
  if (inp.fire && p.healT) p.healT = 0;
  if (p.healT && (p.healT -= dt) <= 0) { p.healT = 0; p.medkits--; p.hp = Math.min(MAX_HP, p.hp + HEAL_HP); m.events.push({ t: 'heal', id: p.id }); }
  if (inp.wall && p.walls > 0) putWall(m, p);
  if (w) {
    if (p.reloadT > 0) { const was = 1 - p.reloadT / p.reloadN, now = 1 - (p.reloadT - dt) / p.reloadN; for (const [at, s] of stages(w.id)) if (at > was && at <= now) m.events.push({ t: 'load', id: p.id, s }); if ((p.reloadT -= dt) <= 0) { p.reloadT = 0; const n = Math.min(spec.mag - w.mag, w.reserve); w.mag += n; if (!(m.free && p.id === 0)) w.reserve -= n; } }
    else if (!p.healT && !p.swim && w.reserve > 0 && (w.mag === 0 || (inp.reload && w.mag < spec.mag))) { p.reloadT = p.reloadN = spec.reload / (p.skillT > 0 && p.char === 'neel' ? 3 : 1); m.events.push({ t: 'reload', id: p.id }); }
  }
  if (inp.fire && p.fireCd <= 0 && p.reloadT <= 0 && !p.healT) {
    if (w && w.mag <= 0) { if (!p.trigger) m.events.push({ t: 'empty', id: p.id }); } else fire(m, p, w, spec, inp.direct);
  }
  p.trigger = !!inp.fire;

  if (car) return;
  // ---- moving
  const hot = p.ads || inp.fire || m.time - p.lastShot < 0.5; let speed = 6.6; // free: the same to every side, because the body turns to where it runs
  if (p.prone) { speed = p.lie < 1 ? 0.6 : 1.15; const d = wrap(p.yaw - p.lay), turn = (hot ? 6 : 3.5) * dt; if (L > 0.1 || hot || (p.isBot && Math.abs(d) > 1.5)) p.lay = wrap(p.lay + clamp(d, -turn, turn)); if (!hot && !p.isBot) p.face = p.lay; } else if (p.lie > 0.3) speed = 1.6; else if (p.crouch) speed = 2.6; else if (p.swim) speed = 3; else if (p.ads) speed = 3.4; else if (hot) speed = 4.6; if (hot && !p.crouch && mz < -0.3) speed *= 0.8;
  if (p.healT) speed *= 0.45;
  if (!p.swim && p.y < 0 && m.world.height(p.x, p.z) < -0.6) speed *= 0.55;
  const k = Math.min(1, dt * (!p.grounded ? 3 : L < 0.1 ? 13 : 10)); p.vx += (wx * speed - p.vx) * k; p.vz += (wz * speed - p.vz) * k;
  if (inp.jump && !inp.hop && p.grounded) { const q = windowNear(m, p, ...(L > 0.3 ? [wx / Math.hypot(wx, wz), wz / Math.hypot(wx, wz)] : [])) || (L > 0.3 && windowNear(m, p)), to = q && landing(m, p, q); if (to) { p.vault = { t: 0, from: { x: p.x, y: p.y, z: p.z }, sill: to.sill, to, y: q.y + 0.04, dir: to.dir }; p.grounded = false; p.reloadT = p.healT = 0; m.events.push({ t: 'hop', id: p.id }); return climb(m, p, dt); } }
  if (inp.jump && p.grounded) { p.vy = JUMP; p.grounded = false; m.events.push({ t: 'hop', id: p.id }); }
  p.x += p.vx * dt; p.z += p.vz * dt;
  m.world.keep(p);
  m.world.collide(p, RADIUS, BODY);
  const g = Math.max(-1.15, m.world.groundAt(p.x, p.z, p.y));
  if (p.grounded && p.y - g < 0.5) p.y = g;
  else {
    p.vy -= GRAVITY * dt; p.y += p.vy * dt;
    if (p.vy > 0) { const top = m.world.ceilingAt(p.x, p.z, p.y - 0.2) - BODY - 0.05; if (p.y > top) { p.y = top; p.vy = 0; } }
    p.grounded = false; if (p.y <= g) { if (p.vy < -5) m.events.push({ t: 'land', id: p.id }); p.y = g; p.vy = 0; p.grounded = true; }
  }
  pickups(m, p, inp);
}

function fall(m, p, wx, wz, dt) {
  const g = Math.max(-1.15, m.world.groundAt(p.x, p.z, p.y)), high = p.y - g;
  if (p.state === 'fall' && high < 60) { p.state = 'chute'; m.events.push({ t: 'chute', id: p.id }); }
  const chute = p.state === 'chute', sp = chute ? 13 : 19, k = Math.min(1, dt * 2.5);
  p.vx += (wx * sp - p.vx) * k; p.vz += (wz * sp - p.vz) * k; p.vy += ((chute ? -9 : -42) - p.vy) * Math.min(1, dt * (chute ? 3 : 1.5));
  p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
  m.world.keep(p);
  if (high < 4) m.world.collide(p, RADIUS, BODY);
  if (p.y <= g + 0.05) { p.y = g; p.vy = 0; p.vx = p.vz = 0; p.grounded = true; p.state = 'ground'; p.landT = m.time; m.events.push({ t: 'land', id: p.id, first: true }); }
}

function skill(m, p, inp, dt) {
  const c = CHARS[p.char];
  if (inp.skill && p.skillCd <= 0) {
    p.skillCd = c.cd; p.skillT = c.time; m.events.push({ t: 'skill', id: p.id, char: p.char });
  }
  p.skillT = Math.max(0, p.skillT - dt);
}
function putWall(m, p) {
  const x = p.x - Math.sin(p.yaw) * 1.7, z = p.z - Math.cos(p.yaw) * 1.7, y = m.world.height(x, z);
  p.walls--; p.wallT = m.time; if (m.guest) return;
  const obs = m.world.add({ type: 'box', x, z, hx: 1.5, hz: 0.18, y0: Math.min(y, p.y) - 1, y1: Math.max(y, p.y) + 1.95, rot: p.yaw, kind: 'cover', hp: WALL_HP });
  const w = { obs, life: WALL_LIFE, id: m.nextId++ }; m.walls.push(w); m.events.push({ t: 'wall', id: p.id, wall: w });
}

/** distance along a ray to a person, and whether it is the head */
export function rayPerson(p, ox, oy, oz, d, max) {
  const wet = afloat(p); if (p.prone || wet) {
    const lift = wet ? 0.92 : 0, f = { x: -Math.sin(p.lay), z: -Math.cos(p.lay) }; let t = max, head = false; const ball = (l, h, r) => { const x = ox - p.x - f.x * l, y = oy - p.y - h, z = oz - p.z - f.z * l, b = x * d.x + y * d.y + z * d.z, q = b * b - (x * x + y * y + z * z - r * r), k = -b - Math.sqrt(Math.max(0, q)); return q >= 0 && k > 0 && k < t ? ((t = k), true) : false; };
    for (const [l, r] of LYING) ball(l, lift + r * 0.9, r); if (ball(wet ? 0.5 : 0.46, headH(p), 0.19)) head = true; return t < max ? { t, head } : null;
  }
  const hy = p.y + headH(p), rx = ox - p.x, rz = oz - p.z, ry = oy - hy;
  const b = rx * d.x + ry * d.y + rz * d.z, c = rx * rx + ry * ry + rz * rz - 0.19 * 0.19, q = b * b - c;
  const th = q >= 0 && -b - Math.sqrt(q) > 0 ? -b - Math.sqrt(q) : Infinity;
  const A = d.x * d.x + d.z * d.z, B = rx * d.x + rz * d.z, C = rx * rx + rz * rz - 0.33 * 0.33, Q = B * B - A * C; let tb = Infinity;
  if (Q >= 0 && A > 1e-9) { const t = (-B - Math.sqrt(Q)) / A, y = oy + d.y * t; if (t > 0 && y > p.y && y < hy - 0.17) tb = t; }
  const t = Math.min(th, tb); return t < max ? { t, head: th <= tb } : null;
}
function trace(m, self, ox, oy, oz, d, max, from = 0) {
  const own = carOf(m, self)?.obs, top = own?.y1; if (own) own.y1 = own.y0 - 1; // nobody shoots their own jeep from the seat
  const h = from ? m.world.raycast(ox + d.x * from, oy + d.y * from, oz + d.z * from, d.x, d.y, d.z, max - from) : m.world.raycast(ox, oy, oz, d.x, d.y, d.z, max);
  if (own) own.y1 = top;
  let t = h.t + from, who = null, head = false;
  for (const p of m.players) if (p.team !== self.team && p.alive && p.state !== 'plane') { const q = rayPerson(p, ox, oy, oz, d, t); if (q && q.t > from) { t = q.t; who = p; head = q.head; } }
  return { t, who, head, obs: who ? null : h.obs, terrain: who ? false : h.terrain };
}
function fire(m, p, w, s, direct) {
  p.fireCd = 60 / s.rpm; p.lastShot = m.time; if (w) w.mag--;
  const ex = p.x, ey = p.y + eyeH(p), ez = p.z; let d = forward(p.yaw, p.pitch);
  if (!direct) { // the bullet goes from the chest to whatever the crosshair is on
    const c = cameraOf(m, p), h = trace(m, p, c.x, c.y, c.z, c.f, 320, c.d);
    const tx = c.x + c.f.x * h.t - ex, ty = c.y + c.f.y * h.t - ey, tz = c.z + c.f.z * h.t - ez, L = Math.hypot(tx, ty, tz) || 1; d = { x: tx / L, y: ty / L, z: tz / L };
  }
  const moving = Math.hypot(p.vx, p.vz) > 2; let cone = direct ? 0.004 + s.spread * (s.pellets > 1 ? 1 : 0.2) : s.spread * (s.pellets > 1 ? (p.ads ? 0.75 : 1) : p.ads ? 0.1 : 1) * (moving ? 1.35 : 1) * (p.prone ? 0.5 : p.crouch ? 0.75 : 1) + (s.pellets > 1 ? 0 : p.heat * 0.012);
  if (p.skillT > 0 && p.char === 'shuvro') cone *= 0.35;
  p.heat = Math.min(1, p.heat + (s.auto ? 0.16 : 0.5));
  if (m.replay) return; const ends = [], sum = new Map(), max = s.melee ? s.range : 300;
  for (let i = 0; i < s.pellets; i++) {
    const a = m.rnd() * 6.283, r = Math.sqrt(m.rnd()) * cone, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let x = d.x + rx * Math.cos(a) * r, y = d.y + Math.sin(a) * r, z = d.z + rz * Math.cos(a) * r; const L = Math.hypot(x, y, z); x /= L; y /= L; z /= L;
    const h = trace(m, p, ex, ey, ez, { x, y, z }, max);
    ends.push({ x: ex + x * h.t, y: ey + y * h.t, z: ez + z * h.t, on: h.who ? 'body' : h.obs ? h.obs.kind : h.terrain ? 'ground' : null });
    const fall = 1 - 0.5 * clamp((h.t - s.range) / s.range, 0, 1);
    if (h.who) { const q = sum.get(h.who) || { dmg: 0, head: false, end: ends[i] }; q.dmg += s.dmg * fall * (h.head ? s.head : 1); q.head ||= h.head; sum.set(h.who, q); }
    else if (m.guest) continue; else if (h.obs?.kind === 'cover') h.obs.hp -= s.dmg * fall; else if (h.obs?.car && !h.obs.car.seats.some(q => q !== null && m.players[q].team === p.team)) hurtCar(m, h.obs.car, s.dmg * fall, p);
  }
  m.events.push({ t: 'shot', id: p.id, w: w ? w.id : 'fist', ends });
  for (const [who, q] of sum) damage(m, who, q.dmg, p, w ? w.id : 'fist', q.head, q.end);
}

function damage(m, p, dmg, by, w, head = false, at = null) {
  if (!p.alive || m.guest || m.phase === 'over' || (by && by !== p && by.team === p.team)) return;
  if (by && by !== p && by.isBot) dmg *= 0.55; // bots hit softer, so fights last and beginners can react
  if (by) {
    if (p.armor > 0) { const a = Math.min(p.armor, dmg * 0.4); p.armor -= a; dmg -= a; }
    p.lastHit = m.time; p.hitBy = by.id; by.dealt += Math.min(dmg, p.hp);
    m.events.push({ t: 'hit', by: by.id, id: p.id, dmg, head, at });
  }
  p.hp -= dmg; if (p.hp > 0) return;
  if (!p.down && (p.state === 'ground' || p.state === 'car') && m.players.some(q => q !== p && q.team === p.team && q.alive && !q.down)) return knock(m, p, by, w, head);
  die(m, p, by, w, head);
}
const DOWN_HP = 100, BLEED = 2.6;
function knock(m, p, by, w, head) {
  leave(m, p); Object.assign(p, { down: true, swim: false, vault: null, hp: DOWN_HP, healT: 0, reloadT: 0, skillT: 0, ads: false, crouch: true, prone: false, lie: 0, helpId: null, downBy: by ? by.id : null, downW: w }); m.events.push({ t: 'down', id: p.id, by: by ? by.id : null, w, head });
}
function crawl(m, p, wx, wz, dt) {
  const k = Math.min(1, dt * 8), held = m.players.some(q => q.helpId === p.id); p.crouch = true; p.vx += (wx * (held ? 0 : 1.2) - p.vx) * k; p.vz += (wz * (held ? 0 : 1.2) - p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt; m.world.collide(p, RADIUS, 1); p.y = Math.max(-1.15, m.world.groundAt(p.x, p.z, p.y));
  if (!m.guest && !held && (p.hp -= BLEED * dt) <= 0) die(m, p, null, p.downW);
}
export const mateDown = (m, p, r = 2.3) => m.players.find(q => q !== p && q.team === p.team && q.alive && q.down && Math.abs(q.y - p.y) < 1.5 && Math.hypot(q.x - p.x, q.z - p.z) < r);
/** the one button for everything nearby: get out, help a mate, get in */
function use(m, p) {
  if (m.guest) return true;
  if (p.state === 'car') { leave(m, p); return true; } const q = mateDown(m, p); if (q) { if (p.helpId !== q.id) { p.helpId = q.id; p.helpT = HELP_TIME; p.healT = p.reloadT = 0; m.events.push({ t: 'help', id: p.id, who: q.id }); } return true; }
  const d = dropNear(m, p); if (d) { openDrop(m, p, d, dropLoot); return true; }
  const c = carNear(m, p); return !!c && enter(m, p, c);
}
function help(m, p, inp, dt) { if (p.helpId === null || m.guest) return; const q = m.players[p.helpId]; if (!q.alive || !q.down || inp.fire || inp.heal || p.state !== 'ground' || Math.hypot(q.x - p.x, q.z - p.z) > 2.8) { p.helpId = null; return; } if ((p.helpT -= dt) <= 0) { p.helpId = null; q.down = false; q.crouch = false; q.hp = 70; m.events.push({ t: 'up', id: q.id, by: p.id }); } }
function die(m, p, by, w, head = false) {
  if (!p.alive) return; leave(m, p); const killer = p.down && p.downBy != null ? m.players[p.downBy] : by;
  p.hp = 0; p.alive = false; p.down = false; p.healT = p.reloadT = 0; p.helpId = null; p.deadT = 3; if (killer) killer.kills++;
  m.events.push({ t: 'kill', by: killer ? killer.id : null, id: p.id, w, head });
  if (m.mode === 'training') return;
  const bag = p.weapons.filter(Boolean).map(g => [g.id, { mag: g.mag, reserve: g.reserve }]); if (p.medkits) bag.push(['med', {}]); if (p.walls) bag.push(['wall', {}]); if (p.armor > 30) bag.push(['vest', { left: p.armor }]); bag.push(['ammo', {}]);
  bag.forEach(([item, extra], i) => dropLoot(m, item, p.x + Math.cos(i * 1.7) * 0.9, p.z + Math.sin(i * 1.7) * 0.9, extra));
  const team = m.players.filter(q => q.team === p.team), on = team.filter(q => q.alive);
  if (on.length) { if (on.every(q => q.down)) for (const q of on) die(m, q, null, q.downW); return; }
  const left = new Set(m.players.filter(q => q.alive).map(q => q.team)); for (const q of team) q.place = left.size + 1;
  if (m.mode === 'br' && left.size === 1 && m.phase !== 'over') { m.winTeam = [...left][0]; for (const q of m.players) if (q.team === m.winTeam) { q.place = 1; if (q.alive) m.winner = q.id; } m.phase = 'over'; m.events.push({ t: 'over', winner: m.winner }); }
}

export function lootNear(m, p, r = 1.7) { return m.loot.filter(l => Math.abs(l.y - p.y) < 1.5 && Math.hypot(l.x - p.x, l.z - p.z) < r); }
function pickups(m, p, inp) {
  if (m.guest) return;
  for (const l of lootNear(m, p).sort((a, b) => (b.item === 'm7') - (a.item === 'm7'))) {
    if (WEAPONS[l.item]) {
      const s = WEAPONS[l.item], own = p.weapons.find(g => g?.id === l.item), mag = l.mag ?? s.mag, res = l.reserve ?? s.mag * 2;
      if (own) { if (own.reserve >= s.mag * 5) continue; own.reserve = Math.min(s.mag * 6, own.reserve + mag + res); }
      else {
        let i = p.weapons.indexOf(null);
        if (i < 0) { if (!inp.pickup) continue; i = p.cur === BACK ? p.last || 0 : p.cur; const old = p.weapons[i]; dropLoot(m, old.id, p.x, p.z, { mag: old.mag, reserve: old.reserve }); inp = {}; }
        const bare = !p.weapons[p.cur]; p.weapons[i] = { id: l.item, mag, reserve: res }; if (bare) p.cur = i; p.reloadT = 0;
      }
    } else if (l.item === 'ammo') { const g = p.weapons.filter(q => q && q.reserve < WEAPONS[q.id].mag * 6); if (!g.length) continue; for (const q of g) q.reserve = Math.min(WEAPONS[q.id].mag * 6, q.reserve + WEAPONS[q.id].mag * 2); }
    else if (l.item === 'med') { if (p.medkits >= 5) continue; p.medkits++; }
    else if (l.item === 'wall') { if (p.walls >= 6) continue; p.walls++; }
    else if (l.item === 'vest') { const a = l.left ?? 100; if (p.armor >= a) continue; p.armor = a; }
    m.loot.splice(m.loot.indexOf(l), 1); m.events.push({ t: 'pickup', id: p.id, item: l.item });
  }
}
