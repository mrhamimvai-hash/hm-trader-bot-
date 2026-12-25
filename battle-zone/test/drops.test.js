import test from 'node:test'; import assert from 'node:assert/strict';
import { createMatch, step, NO_INPUT, dropLoot } from '../src/sim/match.js'; import { WEAPONS, ITEMS } from '../src/sim/config.js'; import { DROP, callDrop, dropNear } from '../src/sim/drops.js';
const DT = 1 / 30, run = (m, sec, inp = {}, each) => { const ev = []; for (let t = 0; t < sec; t += DT) { ev.push(...step(m, DT, { ...NO_INPUT, ...inp })); each?.(m); } return ev; };
const field = () => { const m = createMatch({ mode: 'test', seed: 3, bots: 1 }); m.players[1].idle = true; m.players[1].x = 60; return m; };
const put = (m, p, x, z) => { p.x = x; p.z = z; p.y = m.world.groundAt(x, z, m.world.height(x, z)); };
test('no gun is simply the best: each one leads somewhere', () => {
  const kill = w => (Math.ceil(200 / (w.dmg * w.pellets)) - 1) * 60 / w.rpm, { ak, m4, m14, m7, ump, mp5, skorp, mp40, m1887, m10, m590 } = WEAPONS; for (const s of [ump, mp5, skorp, mp40]) { assert.ok(kill(s) < Math.min(kill(ak), kill(m4)) + 0.02, `${s.name} wins up close ${kill(s)}`); assert.ok(m4.range > s.range * 2); }
  assert.ok(kill(ak) !== kill(m4) && ak.spread > m4.spread && ak.kick > m4.kick && ak.dmg > m4.dmg); assert.ok(m14.range > ak.range && m7.range > m14.range && kill(m14) > kill(ak)); assert.ok(m1887.mag < 3 && m1887.dmg > m590.dmg && m10.rpm > m590.rpm * 2 && m10.dmg < m590.dmg);
});
test('a plane brings an airdrop: it is called, falls under a parachute and lands on open ground inside the circle', () => {
  for (const seed of [1, 2, 3, 4]) { const m = createMatch({ mode: 'br', seed }); m.plane = null; m.phase = 'live'; for (const p of m.players) { p.state = 'ground'; p.idle = true; p.hp = 1e9; put(m, p, 0, 0); } const ev = run(m, DROP.times[0] + 30, {}); const called = ev.find(e => e.t === 'dropcall'), landed = ev.find(e => e.t === 'dropland'); assert.ok(called && landed, `seed ${seed}`);
    const d = m.drops[0]; assert.ok(d.landed && Math.abs(d.y - m.world.height(d.x, d.z)) < 0.05 && d.y > 0, `seed ${seed} stands at ${d.y}`); assert.ok(Math.hypot(d.x - called.x, d.z - called.z) < 0.01); assert.ok(m.time - DROP.times[0] > 8); }
});
test('the first to press the button opens it: the M7, better armour and medicine lie around it', () => {
  const m = field(), p = m.players[0], d = callDrop(m, 6, 0); run(m, 25); assert.ok(d.landed); put(m, p, d.x + 1.6, d.z); assert.equal(dropNear(m, p), d); const ev = run(m, 0.1, { pickup: true }); assert.ok(ev.some(e => e.t === 'dropopen' && e.id === 0)); assert.ok(d.opened); assert.equal(dropNear(m, p), null);
  run(m, 2); const near = [...m.loot.map(l => l.item), ...p.weapons.filter(Boolean).map(g => g.id)]; assert.ok(near.includes('m7')); assert.ok(p.armor === 150 || m.loot.some(l => l.item === 'vest' && l.left === 150));
});
test('the crate is solid: it stops bullets and people', () => { const m = field(), p = m.players[0], d = callDrop(m, 0, -5); run(m, 25); put(m, p, 0, 0); let close = 9; run(m, 2, { mz: 1, yaw: 0 }, () => { close = Math.min(close, Math.hypot(p.x - d.x, p.z - d.z)); }); assert.ok(close > 0.9 && close < 1.6, `${close}`); assert.ok(m.world.raycast(d.x, d.y + 0.6, d.z + 6, 0, 0, -1, 20).t < 6); });
test('with both hands full, taking a gun from a crate takes the M7 first', () => { const m = field(), p = m.players[0]; p.weapons = [{ id: 'm4', mag: 30, reserve: 0 }, { id: 'm590', mag: 5, reserve: 0 }]; dropLoot(m, 'm14', p.x + 0.5, p.z); dropLoot(m, 'm7', p.x - 0.5, p.z); step(m, DT, { ...NO_INPUT, pickup: true }); assert.equal(p.weapons[0].id, 'm7'); });
test('bots go for an airdrop', () => { let got = 0; for (const seed of [1, 2, 3, 4, 5, 6]) { const m = createMatch({ mode: 'br', seed }), hero = m.players[0]; const ev = run(m, 130, {}, () => { hero.hp = 200; }); if (ev.some(e => e.t === 'dropopen' && e.id)) got++; } assert.ok(got >= 3, `opened in ${got} of 6`); });
