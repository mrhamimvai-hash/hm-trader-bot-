// The outline of a person's trunk with clothes and pack, measured once from the model, so that arms and guns can be kept out of it.
import * as THREE from 'three';
const ANG = 32, STEP = 0.03, NAMES = ['Body', 'Abdomen', 'Torso', 'Chest'], TRUNK = /^(Body|Hips|Abdomen|Torso|Chest)$/, V = () => new THREE.Vector3(), Q = V(), D = V(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const cache = new WeakMap();
function measure(human, skeleton) {
  if (cache.has(human)) return cache.get(human); const g = human.lods[0], n = human.bones.map(b => b[0]), at = Object.fromEntries(human.bones.map(b => [b[0], b[2]])), P = g.attributes.position, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, zc = at.Torso[2], top = at.UpperArmL[1] - 0.1, low = at.UpperLegL[1] - 0.14, rows = Math.ceil((top - low) / STEP) + 1, R = new Float32Array(rows * ANG);
  for (let i = 0; i < P.count; i++) { let b = 0; for (let j = 1; j < 4; j++) if (sw[i * 4 + j] > sw[i * 4 + b]) b = j; if (!TRUNK.test(n[si[i * 4 + b]])) continue; const x = P.getX(i), z = P.getZ(i) - zc, r = Math.round((P.getY(i) - low) / STEP); if (r < 0 || r >= rows) continue; const k = r * ANG + ((Math.round((Math.atan2(z, x) / (2 * Math.PI)) * ANG) + ANG) % ANG); R[k] = Math.max(R[k], Math.hypot(x, z)); }
  for (let pass = 0; pass < 3; pass++) { const O = R.slice(); for (let r = 0; r < rows; r++) for (let a = 0; a < ANG; a++) if (!O[r * ANG + a]) R[r * ANG + a] = Math.max(O[r * ANG + ((a + 1) % ANG)], O[r * ANG + ((a + ANG - 1) % ANG)], O[Math.max(0, r - 1) * ANG + a], O[Math.min(rows - 1, r + 1) * ANG + a]); }
  const inv = NAMES.map(b => skeleton.boneInverses[n.indexOf(b)]), mid = NAMES.map((b, i) => (at[b][1] + (i < 3 ? at[NAMES[i + 1]][1] : top)) / 2), out = { R, rows, low, top, zc, inv, mid }; cache.set(human, out); return out;
}
export class Shape {
  constructor(human, skeleton, bones) { this.m = measure(human, skeleton); this.bones = NAMES.map(n => bones[n]); this.to = NAMES.map(() => new THREE.Matrix4()); this.back = NAMES.map(() => new THREE.Matrix4()); }
  /** after the trunk has its pose, before the arms get theirs */
  pose() { this.bones.forEach((b, i) => { this.to[i].multiplyMatrices(b.matrixWorld, this.m.inv[i]); this.back[i].copy(this.to[i]).invert(); }); }
  radius(y, ang) { const { R, rows, low } = this.m, r = clamp((y - low) / STEP, 0, rows - 1.001), a = ((ang / (2 * Math.PI)) * ANG + ANG) % ANG, r0 = Math.floor(r), a0 = Math.floor(a) % ANG, a1 = (a0 + 1) % ANG, fr = r - r0, fa = a - Math.floor(a); return (R[r0 * ANG + a0] * (1 - fa) + R[r0 * ANG + a1] * fa) * (1 - fr) + (R[(r0 + 1) * ANG + a0] * (1 - fa) + R[(r0 + 1) * ANG + a1] * fa) * fr; }
  /** the way out, in the world, for a ball of radius `r` around `p`; zero when it is free. `toward`: always leave to this side */
  push(p, r, out, toward) {
    out.set(0, 0, 0); let sum = 0; const { mid, low, top, zc } = this.m;
    for (let i = 0; i < 4; i++) {
      Q.copy(p).applyMatrix4(this.back[i]); const y = Q.y, w = y < mid[i] ? (i ? clamp(1 - (mid[i] - y) / (mid[i] - mid[i - 1]), 0, 1) : 1) : i < 3 ? clamp(1 - (y - mid[i]) / (mid[i + 1] - mid[i]), 0, 1) : 1; if (w <= 0) continue; sum += w; const edge = Math.min(clamp((y - low + 0.06) / 0.06, 0, 1), clamp((top + 0.08 - y) / 0.08, 0, 1)); if (edge <= 0) continue;
      let x = Q.x, z = Q.z - zc, d = Math.hypot(x, z); const deep = this.radius(y, Math.atan2(z, x)) + r - d; if (deep <= 0) continue; if (d < 1e-4) { x = 0; z = d = 1; }
      if (toward) { D.copy(toward).transformDirection(this.back[i]); let t = 0; for (let k = 0; k < 14; k++) { const X = x + D.x * t, Z = z + D.z * t; if (Math.hypot(X, Z) >= this.radius(y, Math.atan2(Z, X)) + r) break; t += 0.03; } if (t > 0) { let a = t - 0.03; for (let k = 0; k < 4; k++) { const m = (a + t) / 2, X = x + D.x * m, Z = z + D.z * m; if (Math.hypot(X, Z) >= this.radius(y, Math.atan2(Z, X)) + r) t = m; else a = m; } } out.addScaledVector(toward, t * w * edge); continue; }
      out.add(D.set(x / d, 0, z / d).transformDirection(this.to[i]).multiplyScalar(deep * w * edge));
    }
    return sum > 0 ? out.multiplyScalar(1 / sum) : out;
  }
}
