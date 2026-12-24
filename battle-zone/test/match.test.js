import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, aimPoint, NO_INPUT } from '../src/sim/match.js';
import { WEAPONS } from '../src/sim/config.js';

const DT = 1 / 30;
const run = (m, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += DT) ev.push(...step(m, DT, { ...NO_INPUT, ...inp })); return ev; };
/** two people on open ground, facing each other, d metres apart */
function duel(d = 10, opt = {}) {
  const m = createMatch({ mode: 'test', seed: 3, bots: 1, ...opt });
  const [a, b] = m.players; b.idle = true;
  const y = m.world.height(0, 0);
  m.world = flat(m.world, y);
  Object.assign(a, { x: 0, z: 0, y, yaw: 0, pitch: 0 }); Object.assign(b, { x: 0, z: -d, y, yaw: Math.PI });
  return { m, a, b };
}
function flat(w, y) {
  const o = Object.create(w); o.height = () => y;
  o.raycast = (ox, oy, oz, dx, dy, dz, max) => dy < 0 && (oy - y) / -dy < max ? { t: (oy - y) / -dy, terrain: true } : { t: max };
  o.collide = () => {}; o.groundAt = () => y; o.add = x => x; o.remove = () => {};
  return o;
}
const give = (p, id) => { p.weapons = [{ id, mag: WEAPONS[id].mag, reserve: WEAPONS[id].mag * 2 }, null]; p.cur = 0; };

test('forward input walks the way the player faces', () => {
  const { m, a } = duel(50); run(m, 1, { mz: 1 });
  assert.ok(a.z < -4 && Math.abs(a.x) < 0.1);
});
test('crouching is slower than running', () => {
  const r = duel(50), c = duel(50); run(r.m, 1, { mz: 1 }); run(c.m, 1, { mz: 1, crouch: true });
  assert.ok(Math.abs(c.a.z) < Math.abs(r.a.z) * 0.6);
});
test('jumping leaves the ground and lands again', () => {
  const { m, a } = duel(50), y = a.y; step(m, DT, { ...NO_INPUT, jump: true }); run(m, 0.25);
  assert.ok(a.y > y + 0.5); run(m, 1.5); assert.equal(a.y, y);
});
test('a rifle aimed at an enemy takes health and uses ammo', () => {
  const { m, a, b } = duel(10); give(a, 'ar');
  const p = aimPoint(m, a, b, 'chest'); run(m, 0.5, { ...p, fire: true, ads: true });
  assert.ok(b.hp < 200); assert.ok(a.weapons[0].mag < WEAPONS.ar.mag);
});
test('a head shot hurts more than a body shot', () => {
  const dmg = part => { const { m, a, b } = duel(6); give(a, 'sr'); step(m, DT, { ...NO_INPUT, ...aimPoint(m, a, b, part), fire: true, ads: true }); return 200 - b.hp; };
  assert.ok(dmg('chest') > 0); assert.ok(dmg('head') > dmg('chest'));
});
test('fire rate is limited by the weapon', () => {
  const { m, a } = duel(100); give(a, 'ar'); run(m, 1, { fire: true });
  const used = WEAPONS.ar.mag - a.weapons[0].mag;
  assert.ok(Math.abs(used - WEAPONS.ar.rpm / 60) <= 2, `${used}`);
});
test('an empty gun reloads itself from the reserve', () => {
  const { m, a } = duel(100); give(a, 'sg'); a.weapons[0].mag = 1;
  run(m, WEAPONS.sg.reload + 0.5, {}); assert.equal(a.weapons[0].mag, 1);
  step(m, DT, { ...NO_INPUT, fire: true }); run(m, WEAPONS.sg.reload + 1);
  assert.equal(a.weapons[0].mag, WEAPONS.sg.mag); assert.equal(a.weapons[0].reserve, WEAPONS.sg.mag);
});
test('no reserve means no reload', () => {
  const { m, a } = duel(100); give(a, 'ar'); a.weapons[0].mag = 0; a.weapons[0].reserve = 0;
  run(m, 4, { fire: true }); assert.equal(a.weapons[0].mag, 0);
});
test('a vest absorbs part of the damage and wears out', () => {
  const hit = armor => { const { m, a, b } = duel(6); b.armor = armor; give(a, 'sr'); step(m, DT, { ...NO_INPUT, ...aimPoint(m, a, b, 'chest'), fire: true, ads: true }); return b; };
  assert.ok(hit(100).hp > hit(0).hp); assert.ok(hit(100).armor < 100);
});
test('killing the last enemy wins the match', () => {
  const { m, a, b } = duel(6, { mode: 'br' }); m.phase = 'live'; a.state = b.state = 'ground'; b.hp = 5; give(a, 'ar');
  const ev = run(m, 1, { ...aimPoint(m, a, b, 'chest'), fire: true, ads: true });
  assert.ok(!b.alive); assert.equal(a.kills, 1); assert.equal(m.phase, 'over'); assert.equal(m.winner, a.id); assert.equal(a.place, 1); assert.equal(b.place, 2);
  assert.ok(ev.some(e => e.t === 'kill' && e.by === a.id && e.id === b.id));
});
test('a dead player drops the loot they carried', () => {
  const { m, a, b } = duel(6); give(b, 'sg'); b.hp = 1; give(a, 'ar'); const n = m.loot.length;
  run(m, 0.5, { ...aimPoint(m, a, b, 'chest'), fire: true, ads: true });
  assert.ok(m.loot.length > n); assert.ok(m.loot.some(l => l.item === 'sg' && Math.hypot(l.x - b.x, l.z - b.z) < 3));
});
test('a med kit heals after a few seconds and moving on fire cancels it', () => {
  const { m, a } = duel(100); a.hp = 50; a.medkits = 1; step(m, DT, { ...NO_INPUT, heal: true }); run(m, 1); assert.equal(a.hp, 50);
  run(m, 3); assert.ok(a.hp > 100); assert.equal(a.medkits, 0);
  a.hp = 50; a.medkits = 1; give(a, 'ar'); step(m, DT, { ...NO_INPUT, heal: true }); run(m, 0.3, { fire: true }); run(m, 4); assert.equal(a.hp, 50); assert.equal(a.medkits, 1);
});
test('the cover wall stops bullets, then breaks', () => {
  const m = createMatch({ mode: 'test', seed: 3, bots: 1 }); const [a, b] = m.players; b.idle = true;
  const w = m.world, s = w.lootSpots.find(s => { for (let d = 0; d < 9; d += 0.5) if (Math.abs(w.height(s.x, s.z - d) - s.y) > 0.5) return false; return !w.raycast(s.x, s.y + 1.2, s.z, 0, 0, -1, 9).obs && !w.raycast(s.x + 1, s.y + 1.2, s.z, 0, 0, -1, 9).obs && !w.raycast(s.x - 1, s.y + 1.2, s.z, 0, 0, -1, 9).obs; });
  Object.assign(a, { x: s.x, z: s.z, y: s.y, yaw: 0, pitch: 0, walls: 1 }); Object.assign(b, { x: s.x, z: s.z - 7, y: w.height(s.x, s.z - 7) });
  step(m, DT, { ...NO_INPUT, wall: true }); assert.equal(a.walls, 0); assert.equal(m.walls.length, 1);
  give(a, 'ar'); a.weapons[0].reserve = 0; run(m, 1, { ...aimPoint(m, a, b, 'chest'), fire: true });
  assert.equal(b.hp, 200); assert.ok(m.walls[0].obs.hp < 400);
  m.walls[0].obs.hp = 1; a.weapons[0].mag = 5; run(m, 0.5, { ...aimPoint(m, a, b, 'chest'), fire: true }); assert.equal(m.walls.length, 0);
});
test('walking over loot picks it up', () => {
  const { m, a } = duel(100); m.loot = [{ id: 1, item: 'ar', x: a.x, y: a.y, z: a.z }, { id: 2, item: 'med', x: a.x, y: a.y, z: a.z }, { id: 3, item: 'vest', x: a.x, y: a.y, z: a.z }];
  a.weapons = [null, null]; a.medkits = 0; run(m, 0.2);
  assert.equal(a.weapons[a.cur].id, 'ar'); assert.equal(a.medkits, 1); assert.equal(a.armor, 100); assert.equal(m.loot.length, 0);
});
test('with both slots full a gun is only swapped when asked', () => {
  const { m, a } = duel(100); a.weapons = [{ id: 'ar', mag: 1, reserve: 0 }, { id: 'sg', mag: 1, reserve: 0 }]; a.cur = 0;
  m.loot = [{ id: 1, item: 'sr', x: a.x, y: a.y, z: a.z }]; run(m, 0.2); assert.equal(m.loot.length, 1);
  step(m, DT, { ...NO_INPUT, pickup: true }); assert.equal(a.weapons[0].id, 'sr'); assert.ok(m.loot.some(l => l.item === 'ar'));
});
test('outside the zone hurts, inside does not', () => {
  const { m, a, b } = duel(100, { mode: 'br' }); m.phase = 'live'; a.state = b.state = 'ground'; m.zone.x = 500; m.zone.z = 0; m.zone.r = 450; m.zone.dps = 5; m.zone.wait = 99;
  run(m, 2); assert.ok(a.hp < 200); const h = a.hp; m.zone.x = 0; run(m, 2); assert.equal(a.hp, h);
});
test('the next safe circle always lies inside the current one', () => {
  for (let s = 0; s < 20; s++) { const z = createMatch({ mode: 'br', seed: s, bots: 1 }).zone; assert.ok(Math.hypot(z.nx - z.x, z.nz - z.z) + z.nr <= z.r + 1e-6); }
});
test('Rudra runs faster while the skill is on, and it has a cooldown', () => {
  const base = duel(100), s = duel(100, { char: 'rudra' }); run(base.m, 1, { mz: 1 }); step(s.m, DT, { ...NO_INPUT, skill: true }); run(s.m, 1, { mz: 1 });
  assert.ok(s.a.z < base.a.z * 1.2); assert.ok(s.a.skillCd > 20);
});
test('Maya heals herself', () => { const { m, a } = duel(100, { char: 'maya' }); a.hp = 60; step(m, DT, { ...NO_INPUT, skill: true }); run(m, 7); assert.ok(a.hp >= 115); });
test('Bagha blocks damage with the shield', () => {
  const { m, a, b } = duel(6, { char: 'bagha' }); step(m, DT, { ...NO_INPUT, skill: true }); assert.ok(a.shield > 0);
  give(b, 'ar'); m.damage(a, 30, b, 'ar', false); assert.equal(a.hp, 200);
});
test('Eagle marks enemies close by', () => { const { m, a, b } = duel(30, { char: 'eagle' }); step(m, DT, { ...NO_INPUT, skill: true }); assert.ok(b.revealed > 0); });
test('Shuvro shoots much straighter while the skill is on', () => {
  const wide = on => { const { m, a } = duel(100, { char: 'shuvro' }); give(a, 'ar'); if (on) step(m, DT, { ...NO_INPUT, skill: true }); const n = []; for (let i = 0; i < 150; i++) { step(m, DT, { ...NO_INPUT, fire: true }); for (const e of m.events) if (e.t === 'shot' && e.id === 0) n.push(Math.atan2(e.ends[0].x - a.x, a.z - e.ends[0].z)); m.events.length = 0; } assert.ok(n.length > 15); const c = n.reduce((x, y) => x + y) / n.length; return Math.sqrt(n.reduce((x, y) => x + (y - c) ** 2, 0) / n.length); };
  assert.ok(wide(true) < wide(false) * 0.7, `${wide(true)} ${wide(false)}`);
});
test('Neel reloads three times as fast while the skill is on', () => {
  const time = on => { const { m, a } = duel(100, { char: 'neel' }); give(a, 'ar'); a.weapons[a.cur].mag = 3; if (on) step(m, DT, { ...NO_INPUT, skill: true }); step(m, DT, { ...NO_INPUT, reload: true }); let t = 0; while (a.reloadT > 0 && t < 9) { step(m, DT, NO_INPUT); t += DT; } return t; };
  assert.ok(Math.abs(time(false) / time(true) - 3) < 0.15);
});

test('in battle royale everyone rides the plane, jumps, and lands on foot', () => {
  const m = createMatch({ mode: 'br', seed: 5, bots: 9 }); assert.equal(m.players.length, 10); assert.equal(m.players[0].state, 'plane');
  run(m, 3); step(m, DT, { ...NO_INPUT, jump: true }); assert.equal(m.players[0].state, 'fall');
  run(m, 40); for (const p of m.players) assert.ok(!p.alive || p.state === 'ground', p.name);
});
test('a player who never jumps is dropped before the plane leaves', () => {
  const m = createMatch({ mode: 'br', seed: 6, bots: 1 }); run(m, 45); const p = m.players[0]; assert.equal(p.state, 'ground'); assert.ok(Math.hypot(p.x, p.z) < 226);
});
test('training targets come back after they are destroyed', () => {
  const m = createMatch({ mode: 'training', seed: 2 }); const [a, b] = m.players; assert.ok(m.players.length > 4); assert.ok(a.weapons[0] && a.weapons[1]);
  m.damage(b, 999, a, 'ar', false); assert.ok(!b.alive); run(m, 4); assert.ok(b.alive); assert.equal(m.phase, 'live');
});

test('running free is as fast to every side; shooting, stepping back is slower than stepping forward', () => {
  const run = (mx, mz, fire) => { const m = createMatch({ mode: 'test', seed: 3 }), p = m.players[0]; Object.assign(p, { state: 'ground', x: 0, z: 0 }); p.y = m.world.height(0, 0); p.weapons[0] = { id: 'ar', mag: 30, reserve: 90 }; for (let i = 0; i < 40; i++) { step(m, 1 / 60, { mx, mz, yaw: 0, pitch: 1, fire }); p.x = p.z = 0; p.y = m.world.groundAt(0, 0, 200); } return Math.hypot(p.vx, p.vz); };
  assert.ok(Math.abs(run(0, 1) - run(1, 0)) < 0.1 && Math.abs(run(0, 1) - run(0, -1)) < 0.1, `${run(0, 1)} ${run(1, 0)} ${run(0, -1)}`); assert.ok(run(0, 1) > 6.3); assert.ok(run(0, -1, true) < run(0, 1, true) * 0.9 && run(0, 1, true) < 5);
});
