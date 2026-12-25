import { WEAPONS } from './config.js';
import { clamp } from './rng.js';
import { carNear, carOf } from './cars.js';
import { dropNear } from './drops.js'; import { makeNav } from './nav.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const eye = p => p.y + (p.prone ? 0.42 : p.crouch ? 1.05 : 1.5);
const usable = g => g && g.mag + g.reserve > 0;
const BEST = { smg: 12, sg: 7, ar: 26, dm: 42, sr: 48 };

export function canSee(m, a, b) {
  const dx = b.x - a.x, dy = b.y + 1.15 - eye(a), dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1;
  return m.world.raycast(a.x, eye(a), a.z, dx / d, dy / d, dz / d, d).t >= d - 0.05;
}

/** whom a squad member stays with: the first of the team still on their feet */
const leadOf = (m, b) => (m.squad > 1 ? m.players.find(q => q.team === b.team && q.alive && !q.down) : null);

/** decide what a bot presses this frame */
export function botInput(m, b, dt) {
  const r = m.rnd, ai = b.ai ||= { think: r() * 0.25, foe: null, err: { x: 0, y: 0 }, strafe: 1, strafeT: 0, stuckT: 0, dodge: 0, px: 0, pz: 0, nerve: r.range(0.75, 1.25), wait: 0 };
  const out = { mx: 0, mz: 0, yaw: b.yaw, pitch: b.pitch, direct: true };

  if (b.down) { const h = m.players.find(q => q.team === b.team && q.alive && !q.down); if (h && dist(b, h) > 2) { out.yaw = Math.atan2(b.x - h.x, b.z - h.z); out.mz = 1; } return out; }
  const lead = leadOf(m, b), human = lead && !lead.isBot && lead !== b;
  if (b.state === 'plane') {
    if (human) { ai.drop = null; ai.hop = lead.state === 'plane' ? 0 : (ai.hop || 0) + dt; out.jump = ai.hop > 0.25 * b.id; return out; } // jump together with the player
    if (!ai.drop) { // choose a village, and jump when the plane is closest to it
      const q = m.plane, along = p => clamp((p.x - q.ox) * q.dx + (p.z - q.oz) * q.dz, -m.world.rules.air.reach, m.world.rules.air.reach);
      const P = m.world.places, p = P[((m.squad > 1 ? b.team : b.id) + m.seed) % P.length], a = r() * 6.28; ai.drop = p.spots ? { ...r.pick(p.spots) } : { x: p.x + Math.cos(a) * 16, z: p.z + Math.sin(a) * 16 }; ai.jumpAt = along(ai.drop) - 12 + r.range(-10, 10);
    }
    out.jump = m.plane.s >= ai.jumpAt; return out;
  }
  if (b.state !== 'ground' && b.state !== 'car') { if (human) ai.drop = { x: lead.x + Math.cos(b.id * 2.1) * 6, z: lead.z + Math.sin(b.id * 2.1) * 6 }; const d = dist(b, ai.drop ||= { x: 0, z: 0 }); out.yaw = Math.atan2(b.x - ai.drop.x, b.z - ai.drop.z); out.mz = clamp(d / 8, 0, 1); return out; }

  const gun = b.weapons[b.cur], armed = usable(gun) ? gun : b.weapons.find(usable);
  if (armed && armed !== gun) { out.slot = b.weapons.indexOf(armed); return out; }

  // ---- look around a few times a second
  if ((ai.think -= dt) <= 0) {
    ai.think = 0.22 + r() * 0.1; let best = null, bs = 1e9;
    for (const e of m.players) {
      if (e.team === b.team || !e.alive || e.state === 'plane') continue;
      const d = dist(b, e), noticed = b.hitBy === e.id && m.time - b.lastHit < 3, loud = m.time - e.lastShot < 1 && d < 60;
      if (m.time - (b.landT ?? -99) < 14 && !noticed) continue; // loot first
      if (d > (!armed ? 9 : m.time < 80 && !noticed ? 28 : 65)) continue;
      const off = Math.abs(wrap(Math.atan2(b.x - e.x, b.z - e.z) - b.yaw));
      if (!(off < 1.05 || d < 7 || noticed || loud)) continue;
      const s = d - (ai.foe === e.id ? 12 : 0) - (noticed ? 20 : 0) + (e.down ? 40 : 0); if (s < bs && canSee(m, b, e)) { bs = s; best = e; }
    }
    if (best) { if (ai.foe !== best.id) { ai.foe = best.id; ai.wait = (0.35 + r() * 0.45) * ai.nerve; ai.spread = 0.09; } ai.seenT = m.time; ai.last = { x: best.x, z: best.z }; ai.sees = true; }
    else { ai.sees = false; if (m.time - (ai.seenT ?? -99) > 4) ai.foe = null; }
    plan(m, b, ai, armed, lead);
  }

  const car = carOf(m, b);
  if (car) { // a passenger only shoots; everybody gets out when the leader does
    if (!lead || lead === b || !car.seats.includes(lead.id)) { out.pickup = Math.abs(car.v) < 9; return out; }
    const f = ai.foe == null ? null : m.players[ai.foe]; if (f?.alive && ai.sees) { fight(m, b, ai, f, armed, out, dt); out.mx = out.mz = 0; out.wall = false; } else out.yaw = b.yaw + wrap(car.yaw - b.yaw) * Math.min(1, dt * 4); return out;
  }
  if (b.helpId !== null) { out.crouch = true; return out; }
  const foe = ai.foe == null ? null : m.players[ai.foe];
  if (foe?.alive && (ai.sees || m.time - ai.seenT < 4)) fight(m, b, ai, foe, armed, out, dt);
  else {
    if (b.hp < 110 && b.medkits && m.time - b.lastHit > 2.5 && !b.healT && b.inZone !== false) out.heal = true;
    if (b.healT) { out.crouch = true; return out; }
    if (ai.goal?.help != null) { const q = m.players[ai.goal.help]; if (!q.alive || !q.down) ai.goal = null; else { ai.goal.x = q.x; ai.goal.z = q.z; if (dist(b, q) < 1.6) { out.pickup = true; return out; } } }
    if (ai.goal?.drop) { if (dropNear(m, b)) { out.pickup = true; ai.goal = null; ai.take = m.time + 3; return out; } }
    if (ai.take > m.time) { const l = m.loot.find(q => q.item === 'm7' && dist(b, q) < 6); if (l && !b.weapons.some(g => g?.id === 'm7')) { if (dist(b, l) < 1.3) out.pickup = true; else ai.goal = { x: l.x, z: l.z, until: m.time + 3 }; } }
    if (ai.goal?.ride && carNear(m, b, 1.2)) { out.pickup = true; ai.goal = null; return out; }
    if (gun && gun.mag < WEAPONS[gun.id].mag * 0.5) out.reload = true;
    if (ai.goal && dist(b, ai.goal) > 0.8) {
      const h = steer(m, b, ai, toward(m, b, ai), dt);
      out.yaw = b.yaw + clamp(wrap(h - b.yaw), -5 * dt, 5 * dt); out.pitch = b.pitch * 0.9; walk(out, h, 1);
      if (ai.dodge > 0.6 && b.grounded && m.world.ceilingAt(b.x, b.z, b.y) === Infinity) out.jump = out.hop = true; // a plain jump: through the windows only people go, or everybody meets too soon; so under a roof nobody jumps
    } else ai.goal = null;
  }
  if (b.skillCd <= 0 && foe && ai.sees && r() < 0.02) out.skill = true;
  return out;
}

const walk = (out, h, k) => { const a = h - out.yaw; out.mz = Math.cos(a) * k; out.mx = -Math.sin(a) * k; };

function fight(m, b, ai, foe, gun, out, dt) {
  const r = m.rnd, seen = ai.sees ? foe : ai.last, d = dist(b, seen), want = Math.atan2(b.x - seen.x, b.z - seen.z);
  ai.spread = Math.max(0.016, ai.spread - dt * 0.03);
  if (!(ai.errT > m.time)) { ai.errT = m.time + 0.18; const a = r() * 6.28, q = ai.spread * ai.nerve * (0.4 + r()); ai.err = { x: Math.cos(a) * q, y: Math.sin(a) * q * 0.6 }; }
  const ty = (ai.sees ? foe.y : b.y) + (foe.prone ? 0.25 : foe.crouch ? 0.7 : 1.15), pitch = Math.atan2(ty - eye(b), d);
  const dy = wrap(want + ai.err.x - b.yaw); out.yaw = b.yaw + clamp(dy, -6 * dt, 6 * dt); out.pitch = b.pitch + clamp(pitch + ai.err.y - b.pitch, -5 * dt, 5 * dt);
  if ((ai.strafeT -= dt) <= 0) { ai.strafeT = 0.6 + r() * 1.1; ai.strafe = r() < 0.2 ? 0 : r() < 0.5 ? -1 : 1; ai.low = d > 18 && r() < 0.3; ai.flat = d > 45 && gun && r() < 0.3; if (ai.flat) { ai.strafe = 0; ai.strafeT = 3 + r() * 3; } }
  const best = gun ? BEST[WEAPONS[gun.id].kind] : 0.9; let h = want, k = 1;
  if (!ai.sees || d > best * 1.35 || !gun) h = want; else if (d < best * 0.45) h = want + Math.PI + ai.strafe * 0.8; else { h = want + (Math.PI / 2) * (ai.strafe || 1); k = ai.strafe ? 0.85 : 0; }
  const z = m.zone; if (z && Math.hypot(b.x - z.x, b.z - z.z) > z.r - 3) { h = Math.atan2(b.x - z.nx, b.z - z.nz); k = 1; }
  walk(out, steer(m, b, ai, h, dt), k); out.crouch = ai.low && k < 1; out.prone = !!ai.flat && k === 0 && ai.sees;
  if (ai.wait > 0) ai.wait -= dt;
  else if (ai.sees && Math.abs(dy) < 0.12 && d < (gun ? WEAPONS[gun.id].range * 1.8 : 1.7)) {
    if (gun && WEAPONS[gun.id].auto && d > (WEAPONS[gun.id].kind === 'smg' ? 14 : 20)) { ai.burst = (ai.burst ?? 0.5) - dt; if (ai.burst < -0.4) ai.burst = 0.3 + r() * 0.4; out.fire = ai.burst > 0; } else out.fire = true;
  }
  if (b.walls && ai.sees && d > 6 && b.hp < 120 && m.time - b.lastHit < 0.6 && m.time - (b.wallT ?? -99) > 7 && r() < 0.05) out.wall = true;
}

function plan(m, b, ai, armed, lead) {
  const r = m.rnd, z = m.zone; if (!z) return;
  if (m.squad > 1) {
    const mate = m.players.find(q => q !== b && q.team === b.team && q.alive && q.down && dist(b, q) < 60 && !m.players.some(h => h !== b && h.team === b.team && h.alive && !h.down && (h.isBot || h.helpId === q.id) && (h.helpId === q.id || dist(h, q) < dist(b, q) - 0.5)));
    if (mate) { if (ai.goal?.help !== mate.id) ai.goal = { x: mate.x, z: mate.z, help: mate.id, until: m.time + 40 }; return; } if (ai.goal?.help != null) ai.goal = null;
    if (lead && lead !== b) {
      const c = carOf(m, lead); if (c && !c.dead && c.seats.includes(null) && dist(b, c) < 40 && Math.abs(c.v) < 8) { ai.goal = { x: c.x, z: c.z, ride: true, until: m.time + 6 }; return; } if (ai.goal?.ride) ai.goal = null;
      const far = dist(b, lead); if ((lead.state === 'ground' || lead.state === 'car') && far > (armed ? 17 : 45) && b.inZone !== false) { const a = b.id * 2.1; ai.goal = { x: lead.x + Math.cos(a) * 5, z: lead.z + Math.sin(a) * 5, follow: true, until: m.time + 4 }; return; }
      if (ai.goal?.follow && far < 9) ai.goal = null;
    }
  }
  const out = Math.hypot(b.x - z.nx, b.z - z.nz) > z.nr * 0.9;
  if (out && (z.wait < 22 || b.inZone === false) && armed || Math.hypot(b.x - z.x, b.z - z.z) > z.r - 4) {
    if (!ai.goal?.zone || Math.hypot(ai.goal.x - z.nx, ai.goal.z - z.nz) > z.nr) { const a = r() * 6.28, q = r() * z.nr * 0.7; ai.goal = { x: z.nx + Math.cos(a) * q, z: z.nz + Math.sin(a) * q, zone: true }; }
    return;
  }
  if (ai.goal?.zone) return;
  const crate = armed && b.hp > 90 && m.drops.find(d => !d.opened && (d.id + b.id * 5) % 3 !== 0 && dist(b, d) < 170 && Math.hypot(d.x - z.x, d.z - z.z) < z.r - 6);
  if (crate) { if (ai.goal?.drop !== crate.id) ai.goal = { x: crate.x, z: crate.z, drop: crate.id, until: m.time + 60 }; return; } if (ai.goal?.drop) ai.goal = null;
  if (ai.goal?.loot && m.loot.some(l => l.id === ai.goal.loot) && m.time < ai.goal.until) return;
  if (ai.goal?.loot) { (ai.skip ||= new Set()).add(ai.goal.loot); ai.goal = null; }
  const wants = l => WEAPONS[l.item] ? b.weapons.includes(null) && !b.weapons.some(g => g?.id === l.item) : l.item === 'vest' ? b.armor < 50 : l.item === 'med' ? b.medkits < 3 : l.item === 'ammo' ? b.weapons.some(g => g && g.reserve < WEAPONS[g.id].mag) : b.walls < 3;
  let best = null, bs = armed ? 45 : 140;
  for (const l of m.loot) { if (l.inside || ai.skip?.has(l.id) || Math.hypot(l.x - z.x, l.z - z.z) > z.r - 5) continue; const d = dist(b, l) + (WEAPONS[l.item] && !armed ? -20 : armed ? 0 : 60); if (d < bs && wants(l)) { bs = d; best = l; } }
  if (best) { ai.goal = { x: best.x, z: best.z, loot: best.id, until: m.time + 25 }; return; }
  if (lead && lead !== b && b.inZone !== false) { if (!ai.goal && r() < 0.06) { const a = r() * 6.28; ai.goal = { x: lead.x + Math.cos(a) * 7, z: lead.z + Math.sin(a) * 7, until: m.time + 6 }; } return; }
  if (!ai.goal || m.time > ai.goal.until) { const a = r() * 6.28, q = Math.sqrt(r()) * z.nr * 0.85; ai.goal = { x: z.nx + Math.cos(a) * q, z: z.nz + Math.sin(a) * q, until: m.time + 30 }; }
}

/** from inside a house to something outside of it: first before the door, then through it */
function outside(m, b, ai, g) {
  const at = (h, q) => { const s = Math.sin(h.rot), c = Math.cos(h.rot), x = q.x - h.x, z = q.z - h.z; return [x * c - z * s, x * s + z * c]; }, within = (h, q, e) => { const [x, z] = at(h, q); return Math.abs(x) < h.hx + e && Math.abs(z) < h.hz + e; };
  const h = (ai.room && within(ai.room, b, 0.7) ? ai.room : null) || m.world.houses.find(h => within(h, b, 0)); ai.room = h; if (!h || !h.door || within(h, g, 0)) { ai.room = null; return null; }
  const [x, z] = at(h, b), p = Math.abs(x) > 0.35 && z < h.hz - 0.3 ? h.at(0, h.hz - 1) : h.door; return Math.atan2(b.x - p.x, b.z - p.z);
}
/** heading to the goal; in a town along the streets instead of against the walls */
function toward(m, b, ai) {
  const g = ai.goal, straight = Math.atan2(b.x - g.x, b.z - g.z); if (!m.world.parking) return (g.ride || g.follow || g.help != null ? outside(m, b, ai, g) : null) ?? straight; const nav = (m.world.nav ||= makeNav(m.world));
  if (!ai.way || ai.wayT < m.time || Math.hypot(ai.wayTo.x - g.x, ai.wayTo.z - g.z) > 4) { ai.wayT = m.time + 2.5 + m.rnd(); ai.wayTo = { x: g.x, z: g.z }; ai.way = dist(b, g) < 60 && nav.open(b, g) ? [] : nav.path(b, g); }
  while (ai.way.length && (dist(b, ai.way[0]) < 1 || (ai.way.length > 1 && dist(b, ai.way[0]) < 4 && nav.open(b, ai.way[1])))) ai.way.shift(); const p = ai.way[0]; return p ? Math.atan2(b.x - p.x, b.z - p.z) : straight;
}
/** heading that avoids what is straight ahead */
function steer(m, b, ai, want, dt) {
  if ((ai.stuckT += dt) > 0.8) { const moved = Math.hypot(b.x - ai.px, b.z - ai.pz); if (moved < 0.7 && ai.goal) { ai.dodge = 1; ai.side = m.rnd() < 0.5 ? -1 : 1; } ai.px = b.x; ai.pz = b.z; ai.stuckT = 0; }
  if (ai.dodge > 0) { ai.dodge -= dt; return want + ai.side * 1.7; }
  const clear = h => { const x = -Math.sin(h), z = -Math.cos(h); let c = 4; for (const s of [-0.36, 0.36]) c = Math.min(c, m.world.raycast(b.x - z * s, b.y + 0.75, b.z + x * s, x, 0, z, 4).t); return c; };
  let best = want, bs = -1e9; const keep = ai.off || 0;
  for (const o of [0, 0.45, -0.45, 0.95, -0.95, 1.5, -1.5]) { const s = clear(want + o) - Math.abs(o) * 1.1 - Math.abs(o - keep) * 0.35; if (s > bs) { bs = s; best = want + o; ai.off = o; } }
  return best;
}
