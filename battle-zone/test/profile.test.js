import test from 'node:test'; import assert from 'node:assert/strict';
import { fresh, levelOf, reward, finishMatch, claim, buy, MISSIONS, SKINS } from '../src/ui/profile.js';
const game = o => ({ win: false, kills: 0, dealt: 0, place: 5, time: 60, mode: 'br', ...o });
test('levels need more and more xp', () => { assert.equal(levelOf(0).level, 1); const a = levelOf(1000).level, b = levelOf(4000).level; assert.ok(a > 1 && b > a && b < a * 3); const l = levelOf(130); assert.ok(l.part >= 0 && l.part < 1); });
test('a win pays more than a loss, and training pays nothing', () => { assert.ok(reward(game({ win: true, kills: 3 })).coins > reward(game({ kills: 3 })).coins); assert.deepEqual(reward(game({ mode: 'training', kills: 9 })), { xp: 0, coins: 0 }); });
test('missions fill up, pay once, and start again the next day', () => {
  const p = fresh('2026-01-01'), m = MISSIONS.find(m => m.of === 'kills'); finishMatch(p, game({ kills: m.need + 2 }), '2026-01-01'); const c = p.coins; assert.ok(claim(p, m.id)); assert.equal(p.coins, c + m.coins); assert.ok(!claim(p, m.id)); assert.equal(p.coins, c + m.coins);
  finishMatch(p, game({}), '2026-01-02'); assert.ok(!claim(p, m.id), 'the new day starts from zero');
});
test('the store takes the price, never twice and never on credit', () => { const p = fresh('d'), s = SKINS.find(s => s.price > 0); assert.ok(!buy(p, s.id)); assert.equal(p.skin, 'std'); p.coins = s.price; assert.ok(buy(p, s.id)); assert.equal(p.coins, 0); assert.equal(p.skin, s.id); assert.ok(buy(p, 'std')); assert.ok(buy(p, s.id)); assert.equal(p.coins, 0); });
