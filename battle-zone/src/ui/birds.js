/** Birdsong: how loud the birds are where the listener stands. Woods sing, open fields hardly do, and gunfire scares the birds quiet. */
const NEAR = 34, FULL = 7, FAR = 95; // a tree counts up to NEAR metres; FULL trees close by are a whole wood; a shot is heard by birds within FAR metres

/** (x, z) => 0 in the open … 1 in a wood */
export function groves(world) {
  if (world.town) return (x, z) => { const T = world.town, X = x + world.ox, Z = z + world.oz, a = T.chunkOf(X - NEAR, Z - NEAR), b = T.chunkOf(X + NEAR, Z + NEAR); let n = 0; for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (const o of T.treesIn(i, j)) { const d = Math.hypot(o.x - X, o.z - Z) / NEAR; if (d < 1) n += (1 - d * d) ** 2; } return 1 - Math.exp((-n * 2.2) / FULL); };
  const cells = new Map(), key = (i, j) => i * 4096 + j; for (const o of world.obstacles) if (o.kind === 'tree') { const k = key(Math.floor(o.x / NEAR), Math.floor(o.z / NEAR)); cells.has(k) ? cells.get(k).push(o) : cells.set(k, [o]); }
  return (x, z) => { let n = 0; const a = Math.floor(x / NEAR), b = Math.floor(z / NEAR); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const o of cells.get(key(i, j)) || []) { const d = Math.hypot(o.x - x, o.z - z) / NEAR; if (d < 1) n += (1 - d * d) ** 2; } return 1 - Math.exp((-n * 2.2) / FULL); };
}

export class Birdsong {
  constructor(world) { this.grove = groves(world); this.level = 0; this.fear = 0; }
  /** a shot or a blast d metres away */
  scare(d) { if (d < FAR) this.fear = Math.max(this.fear, 5 + 7 * (1 - d / FAR)); }
  /** at: { x, z, up: metres above the ground, car, on } => loudness 0..1 */
  step(dt, { x, z, up, car, on }) {
    this.fear = Math.max(0, this.fear - dt); const want = !on || this.fear > 0 ? 0 : (0.12 + 0.88 * this.grove(x, z)) * Math.max(0, 1 - up / 70) * (car ? 0.35 : 1);
    this.level += (want - this.level) * Math.min(1, dt * (want < this.level ? 2.2 : 0.35)); return on || this.level > 0.002 ? this.level : (this.level = 0);
  }
}
