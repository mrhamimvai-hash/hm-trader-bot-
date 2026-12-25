// Finds the spot for the name sign of every village and writes it into town.json: node tools/mymensingh/signs.mjs public/town/town   (after pack.py)
import fs from 'node:fs'; import { readTown } from '../../src/sim/town.js'; import { placeSigns } from '../../src/sim/villages.js';
const P = process.argv[2], f = fs.readFileSync(`${P}.bin`), js = JSON.parse(fs.readFileSync(`${P}.json`)); delete js.signs; js.signs = placeSigns(readTown(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), js)); fs.writeFileSync(`${P}.json`, JSON.stringify(js)); console.log(js.signs.length, 'signs');
