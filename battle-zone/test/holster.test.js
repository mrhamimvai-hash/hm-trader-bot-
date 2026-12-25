import test from 'node:test'; import assert from 'node:assert/strict';
import { createMatch, step, weaponOf } from '../src/sim/match.js';
const DT = 1 / 60, begin = () => { const m = createMatch({ mode: 'training', seed: 3 }), p = m.players[0]; p.weapons = [{ id: 'm4', mag: 30, reserve: 60 }, { id: 'm590', mag: 5, reserve: 10 }]; p.cur = 0; return { m, p, go: (inp, n = 1) => { for (let i = 0; i < n; i++) step(m, DT, { mx: 0, mz: 0, yaw: p.yaw, pitch: 0, ...inp }); } }; };
test('the gun in the hands goes on the back when its slot is chosen again, and comes back', () => { const { p, go } = begin(); go({ slot: 0 }); assert.equal(weaponOf(p).melee, true); assert.ok(p.weapons[0] && p.weapons[1]); go({ slot: 0 }); assert.equal(p.cur, 0); });
test('with both guns on the back the other one can be taken, and a found gun replaces the last one used', () => {
  const { m, p, go } = begin(); go({ slot: 0 }); go({ slot: 1 }); assert.equal(p.cur, 1); go({ slot: 1 }); assert.equal(weaponOf(p).melee, true);
  m.loot = [{ id: 9001, item: 'mp5', x: p.x, y: p.y, z: p.z }]; go({ pickup: true }); assert.deepEqual(p.weapons.map(w => w.id), ['m4', 'mp5']); assert.equal(p.cur, 1);
});
