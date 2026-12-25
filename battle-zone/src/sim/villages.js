import { nearestStreet } from './roam.js';
/** The names of the villages: signs beside their streets, and finding one by its name. */
const made = new WeakMap(), plain = s => s.normalize('NFC').toLowerCase().replace(/[ীি]/g, 'ি').replace(/[ূু]/g, 'ু').replace(/[শষস]/g, 'স').replace(/[নণ]/g, 'ন').replace(/\s+/g, ' ').trim();
/** square ('i,j') -> [{ p: place, x, z, rot }]; a sign looks along the street at whoever comes */
export function signsOf(town) { if (made.has(town)) return made.get(town); const all = new Map(); for (const [n, x, z, rot] of town.signs) { const k = town.chunkOf(x, z).join(), s = { p: town.places[n], x, z, rot }; all.has(k) ? all.get(k).push(s) : all.set(k, [s]); } made.set(town, all); return all; }
/** the spots, [number of the place, x, z, rot]: takes seconds, so it is done once by tools/mymensingh/signs.mjs */
export function placeSigns(town) {
  const taken = []; town.places.forEach((p, n) => {
    if (p.k !== 2 && p.k !== 3) return; const s = nearestStreet(town, p.x, p.z); if (!s) return; const q = town.roadAt(s.x, s.z), w = q ? q.line.w / 2 : 2, c = Math.cos(s.yaw), v = Math.sin(s.yaw);
    for (const along of [0, 9, -9, 18, -18, 30, -30]) for (const side of [1, -1]) for (const off of [1.5, 2.6]) { const x = +(s.x - v * along + c * side * (w + off)).toFixed(1), z = +(s.z - c * along - v * side * (w + off)).toFixed(1), r = town.roadAt(x, z, () => true); if ((r && r.d < r.line.w / 2 + 1.2) || town.wall(x, z, 3) < 1.5 || town.ground(x, z) < -0.15 || taken.some(t => Math.abs(t[1] - x) < 12 && Math.abs(t[2] - z) < 12)) continue; taken.push([n, x, z, +s.yaw.toFixed(2)]); return; }
  }); return taken;
}
/** places whose name begins with, then those whose name holds, what was typed */
export function findPlaces(town, text, most = 12) { const q = plain(text); if (!q) return []; const a = [], b = []; for (const p of town.places) { const n = [plain(p.bn), plain(p.name)]; if (n.some(s => s.startsWith(q))) a.push(p); else if (n.some(s => s.includes(q))) b.push(p); } a.sort((x, y) => x.bn.length - y.bn.length); return [...a, ...b].slice(0, most); }
