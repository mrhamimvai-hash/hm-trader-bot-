import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { EN, t, setLang } from '../src/ui/lang.js';
const dir = new URL('..', import.meta.url).pathname, read = f => fs.readFileSync(dir + f, 'utf8'), bn = /[\u0980-\u09ff]/;
test('every Bangla text in the game has an English one', () => {
  const miss = new Set(), need = s => { if (bn.test(s) && !(s in EN)) miss.add(s); };
  for (const f of ['src/main.js', 'src/ui/hud.js', 'src/ui/hudedit.js', 'src/ui/lobby.js', 'src/ui/entry.js', 'src/ui/friends.js', 'src/sim/cars.js', 'src/ui/profile.js', 'src/ui/controls.js', 'src/sim/config.js', 'src/sim/world.js', 'src/view/quality.js']) for (const m of read(f).replace(/\/\/.*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) need(m[1]);
  const body = read('index.html').replace(/^[\s\S]*<body>/, ''); for (const m of body.matchAll(/>([^<]+)</g)) need(m[1].trim()); for (const m of body.matchAll(/aria-label="([^"]+)"/g)) need(m[1]); assert.deepEqual([...miss], []);
});
test('no Bangla is glued together in template strings, where it could not be translated', () => { for (const f of ['src/main.js', 'src/ui/hud.js', 'src/ui/lobby.js', 'src/ui/entry.js', 'src/ui/friends.js', 'src/ui/hudedit.js']) for (const m of read(f).matchAll(/`[^`]*`/g)) assert.ok(!bn.test(m[0].replace(/\bbtn\([^)]*\)|t\('[^']*'/g, '')), `${f}: ${m[0].slice(0, 90)}`); });
test('texts take values in both languages', () => { setLang('bn'); assert.equal(t('{0} কিল', 3), '3 কিল'); setLang('en'); assert.equal(t('{0} কিল', 3), '3 kills'); for (const [k, v] of Object.entries(EN)) assert.deepEqual(k.match(/\{\d\}/g)?.sort(), v.match(/\{\d\}/g)?.sort(), k); setLang('bn'); });
