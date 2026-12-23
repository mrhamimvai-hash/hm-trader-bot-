import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step } from '../src/sim/match.js';
import { botInput } from '../src/sim/bots.js';
const DT = 1 / 30;

test('full matches played by bots always end with one winner', () => {
  let gun = 0, zone = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const m = createMatch({ mode: 'br', seed, bots: 9 }); let t = 0;
    while (m.phase !== 'over' && t < 480) {
      for (const e of step(m, DT, botInput(m, m.players[0], DT))) if (e.t === 'kill') e.by == null ? zone++ : gun++;
      for (const p of m.players) assert.ok(Number.isFinite(p.x + p.y + p.z + p.hp), `bad number seed ${seed}`);
      t += DT;
    }
    assert.equal(m.phase, 'over', `seed ${seed} never ended`);
    assert.equal(m.players.filter(p => p.alive).length, 1);
    assert.deepEqual(m.players.map(p => p.place).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  }
  assert.ok(gun > zone * 2, `guns ${gun}, zone ${zone}`);
});
