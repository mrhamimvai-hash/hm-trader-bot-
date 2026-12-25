import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { readTown } from '../src/sim/town.js'; import { fieldAt, plants, BLOCK } from '../src/view/crops.js';
const f = fs.readFileSync('public/town/town.bin'), town = readTown(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), JSON.parse(fs.readFileSync('public/town/town.json')));
const over = (X, Z, r, fn) => { for (let x = X - r; x < X + r; x += BLOCK) for (let z = Z - r; z < Z + r; z += BLOCK) for (const p of plants(town, Math.floor(x / BLOCK), Math.floor(z / BLOCK), 0.7)) fn(p); };
test('every field has one crop and a grassy rim', () => { const kinds = new Set(); for (let x = 0; x < 900; x += 7) for (let z = 0; z < 300; z += 7) { const q = fieldAt(x, z); assert.ok(q.r >= 0 && q.r < 1 && q.rim >= 0 && q.rim <= 9.5); kinds.add(q.crop); } assert.deepEqual([...kinds].sort(), ['bare', 'gold', 'green', 'ripe']); });
test('rice stands in the fields of a village, and nothing on streets, in houses or in water', () => { let rice = 0; over(-4299, 13547, 130, p => { if (p.rice) rice++; const q = town.roadAt(p.x, p.z); assert.ok(!q || q.d > q.line.w / 2, 'on a street'); assert.ok(town.wall(p.x, p.z, 1) > 0, 'in a house'); assert.ok(town.ground(p.x, p.z) > -0.3, 'in water'); }); assert.ok(rice > 4000, String(rice)); });
test('no rice in the middle of the town', () => { over(0, 0, 60, p => assert.ok(!p.rice)); });
test('a piece of ground always grows the same', () => { assert.deepEqual(plants(town, -537, 1693, 0.7), plants(town, -537, 1693, 0.7)); });
