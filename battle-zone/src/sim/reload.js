import { WEAPONS } from './config.js';
/** how many shells are put in by hand while loading, for guns without a magazine */
export const SHELLS = { m1887: 2, m10: 4, m590: 4 };
const FIRST = 0.14, LAST = 0.82;
/** when during loading (0..1) the shell number i is pushed in */
export const shellAt = (id, i) => FIRST + ((LAST - FIRST) * (i + 1)) / SHELLS[id];
/** what is heard while loading: [part of the time 0..1, name of the sound] */
export function stages(id) {
  if (SHELLS[id]) return [...Array.from({ length: SHELLS[id] }, (_, i) => [shellAt(id, i) - 0.02, 'shell_in']), [0.88, { m1887: 'lever', m10: 'rifle_bolt', m590: 'pump' }[id]]];
  const k = WEAPONS[id].kind === 'smg' ? 'smg' : 'rifle'; return [[0.16, k + '_out'], [0.66, k + '_in'], [0.84, k + '_bolt']];
}
const ease = t => t * t * (3 - 2 * t), key = (u, ...k) => { if (u <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (u <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * ease((u - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k.at(-1)[1]; };
/** where the magazine and the left hand are at a part u of the loading: hand 0 at the fore-end, 1 at the magazine; out: pulled from the gun; belt: on its way to the belt; bolt: the hand at the bolt */
export const track = u => ({ hand: key(u, [0, 0], [0.13, 1], [0.92, 1], [1, 0]), out: key(u, [0.17, 0], [0.25, 1], [0.62, 1], [0.7, 0]), belt: key(u, [0.25, 0], [0.42, 1], [0.46, 1], [0.61, 0]), bolt: key(u, [0.73, 0], [0.82, 1], [0.91, 1], [1, 0]), pull: key(u, [0.82, 0], [0.87, 1], [0.9, 0]), shown: u < 0.43 || u > 0.455 });
/** the same for shells: the hand goes from the belt to the gun and back, port 1 at the gun */
export function shells(id, u) { const n = SHELLS[id], d = (LAST - FIRST) / n, i = Math.min(n - 1, Math.floor((u - FIRST) / d)), q = u < FIRST || u > LAST ? 0 : (u - FIRST) / d - i; return { hand: key(u, [0, 0], [0.12, 1], [0.92, 1], [1, 0]), port: u > LAST ? 1 : key(q, [0, 0], [0.55, 1], [0.78, 1], [1, i === n - 1 ? 1 : 0]), shell: u > FIRST - 0.03 && u < LAST && q < 0.75, bolt: key(u, [LAST, 0], [0.86, 1], [0.93, 1], [1, 0]), pull: key(u, [0.86, 0], [0.895, 1], [0.93, 0]) }; }
