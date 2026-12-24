/** The kick of a gun on the view: it rises within a few frames, part of it comes back, and nothing trembles. */
export class Recoil {
  constructor(rnd = Math.random) { this.rnd = rnd; this.clear(); }
  clear() { this.up = this.side = this.back = 0; }
  /** `zoom`: how much of the usual view is seen, so that a scope does not make the kick bigger on the screen */
  add(kick, zoom = 1) { const k = kick * Math.min(1, zoom * 1.35); this.up += k; this.side += (this.rnd() - 0.5) * k * 0.7; this.back += k * 0.35; this.rest = 0.12; }
  /** what to add to the view in this frame */
  step(dt) {
    const k = 1 - Math.exp(-17 * dt), pitch = this.up * k, yaw = this.side * k; this.up -= pitch; this.side -= yaw; if ((this.rest -= dt) > 0) return { pitch, yaw }; const b = this.back * (1 - Math.exp(-7 * dt)); this.back -= b; return { pitch: pitch - b, yaw };
  }
}
