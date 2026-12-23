import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step } from '../src/sim/match.js';
import { botInput } from '../src/sim/bots.js';
const DT = 1 / 30;

test('matches leave time to loot and last a few minutes', () => {
  const len = []; let early = 0;
  for (let seed = 40; seed < 55; seed++) {
    const m = createMatch({ mode: 'br', seed, bots: 9 }); let t = 0;
    while (m.phase !== 'over' && t < 480) { for (const e of step(m, DT, botInput(m, m.players[0], DT))) if (e.t === 'kill' && t < 35) early++; t += DT; }
    len.push(t);
  }
  len.sort((a, b) => a - b);
  assert.ok(early / 15 <= 1, `kills in the first 35 s: ${early / 15} per match`);
  assert.ok(len[7] > 170 && len[7] < 330, `median ${len[7]}`);
  assert.ok(len[1] > 110, `short ${len[1]}`);
});
