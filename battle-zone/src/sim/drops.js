import { rng } from './rng.js';
/** airdrops: a small plane crosses the map and lets a crate go; it falls under a parachute and stands there until somebody opens it */
export const DROP = { times: [78, 145, 210], height: 78, fall: 7.5, speed: 44, run: 210, r: 0.62, h: 1.15 };
const LOOT = [['m7', {}], ['vest', { left: 150 }], ['med', {}], ['med', {}], ['ammo', {}]];

function spot(m, r) { // open, dry and fairly flat ground inside the next circle
  const w = m.world, z = m.zone; for (let i = 0; i < 60; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * Math.min(z.nr * 0.75, 100), x = z.nx + Math.cos(a) * d, y = w.height(x, z.nz + Math.sin(a) * d), q = { x, y, z: z.nz + Math.sin(a) * d }; if (y < 1 || (w.riverDist?.(x, q.z) ?? 99) < 4 || !w.inside(x, q.z, w.rules.open)) continue; const pz = q.z; w.collide(q, 2.4, 2); if (q.x !== x || q.z !== pz) continue;
    if ([[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([h, v]) => Math.abs(w.height(x + h, pz + v) - y) < 0.5) && w.ceilingAt(x, pz, y + 0.5) > y + 40) return { x, z: pz };
  } return null;
}
/** a plane is on its way to this place */
export function callDrop(m, x, z, a = 0.6) {
  const d = { id: m.nextId++, x, z, y: DROP.height + m.world.height(x, z), yaw: a, s: -DROP.run, dx: Math.cos(a), dz: Math.sin(a), away: true, landed: false, opened: false, landT: 0 }; m.drops.push(d); m.events.push({ t: 'dropcall', x, z }); return d;
}
export function stepDrops(m, dt) {
  if (m.zone && m.phase !== 'over' && m.dropN < DROP.times.length && m.time > DROP.times[m.dropN]) { const r = (m.dropRnd ||= rng(m.seed * 7 + 555)), at = spot(m, r); m.dropN++; if (at) callDrop(m, at.x, at.z, r() * 6.283); }
  for (const d of m.drops) {
    if (d.s < DROP.run * 1.6) d.s += DROP.speed * dt; if (d.landed) continue;
    if (d.away) { if (d.s >= 0) { d.away = false; m.events.push({ t: 'droplet', x: d.x, y: d.y, z: d.z }); } continue; }
    const g = m.world.height(d.x, d.z); d.y -= DROP.fall * dt; if (d.y > g) continue; d.y = g; d.landed = true; d.landT = m.time;
    d.obs = m.world.add({ type: 'box', x: d.x, z: d.z, hx: DROP.r, hz: DROP.r, y0: g - 1, y1: g + DROP.h, rot: d.yaw, kind: 'crate' }); m.events.push({ t: 'dropland', x: d.x, y: d.y, z: d.z });
  }
}
/** the closed crate somebody stands next to */
export const dropNear = (m, p, r = 2.2) => m.drops.find(d => d.landed && !d.opened && Math.abs(d.y - p.y) < 2 && Math.hypot(d.x - p.x, d.z - p.z) < r) || null;
export function openDrop(m, p, d, dropLoot) {
  d.opened = true; const more = m.dropRnd ||= rng(m.seed * 7 + 555), k = more(), list = [...LOOT, [k < 0.4 ? 'm14' : k < 0.7 ? 'm1887' : 'ak', {}]], face = Math.atan2(p.z - d.z, p.x - d.x);
  list.forEach(([item, extra], i) => { const a = face + (i - 2.5) * 0.62; dropLoot(m, item, d.x + Math.cos(a) * 1.75, d.z + Math.sin(a) * 1.75, { ...extra, up: 0.24 }); }); m.events.push({ t: 'dropopen', id: p.id, x: d.x, y: d.y, z: d.z });
}
