// the real guns, loaded for tests that show people with a gun in their hands
import fs from 'node:fs'; import { loadGun } from '../src/view/guns.js'; import { WEAPONS } from '../src/sim/config.js';
export const GUNS = Object.keys(WEAPONS).filter(k => k !== 'fist');
for (const id of GUNS) { const b = fs.readFileSync(new URL(`../public/models/gun_${id}.bin`, import.meta.url)); loadGun(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), null); }
