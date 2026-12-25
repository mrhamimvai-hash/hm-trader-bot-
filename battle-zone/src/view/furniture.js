// What stands along the real streets: red and white kerbs, the green strip in the middle, lamps, benches, bushes, boats; and the fronts of the famous old houses.
import * as THREE from 'three'; import { box, cyl, put, merge, tint } from './geo.js'; import { bush } from './trees.js';

export { furnish, boats, oldFronts, FRONT } from '../sim/furnish.js';
const RED1 = 0xb8201c, WHITE = 0xe9e6de;
/** the shapes, a metre being a metre; long things lie along x */
export function kits() {
  const kerb = merge([put(box(1.01, 0.3, 0.16, 1, RED1), -0.5, 0.02, 0), put(box(1.01, 0.3, 0.16, 1, WHITE), 0.5, 0.02, 0)]), arm = e => [put(cyl(0.035, 0.05, 1.9, 6, 0x9aa0a4), 0, 7.95, e * 0.85, e * 1.35), put(box(0.24, 0.1, 0.62, 1, 0x6f767b), 0, 8.2, e * 1.95), put(box(0.18, 0.02, 0.48, 1, 0xf6f4e6), 0, 8.14, e * 1.95)], pole = [put(cyl(0.06, 0.11, 7.9, 8, 0xa7adb1), 0, 3.95, 0), put(cyl(0.15, 0.17, 0.5, 8, 0x7d8387), 0, 0.25, 0)];
  const bench = merge([put(box(1.7, 0.09, 0.46, 1, 0xc9c3b4), 0, 0.46, 0), put(box(1.7, 0.42, 0.08, 1, 0xc9c3b4), 0, 0.72, -0.2, -0.12), ...[-0.62, 0.62].map(x => put(box(0.14, 0.44, 0.42, 1, 0xa8a294), x, 0.21, 0))]);
  const H = new THREE.CylinderGeometry(0.85, 0.85, 8.4, 12, 14, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), p = H.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i) / 4.2, k = Math.max(0.05, 1 - Math.pow(Math.abs(t), 2.6)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.8 * (0.35 + 0.65 * k) + Math.pow(Math.abs(t), 3) * 0.75 + 0.35, p.getZ(i)); } H.computeVertexNormals();
  const sail = new THREE.PlaneGeometry(1.5, 1.7, 4, 3), q = sail.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, Math.sin((q.getX(i) + 0.75) * 2) * 0.16); sail.computeVertexNormals();
  const boat = merge([tint(H, 0x4a3524), put(box(1.3, 0.05, 6.2, 1, 0xb08a5a), 0, 0.12, 0), put(box(1.62, 0.07, 0.12, 1, 0x2f6a4a), 0, 0.33, 2.2), put(box(1.62, 0.07, 0.12, 1, 0x2f6a4a), 0, 0.33, -2.2), put(tint(new THREE.CylinderGeometry(0.82, 0.82, 2.7, 12, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), 0xc9a466), 0, 0.3, 0.7), put(cyl(0.03, 0.045, 3.3, 6, 0x6b4d30), 0, 1.7, -1.6), put(tint(sail, 0xff2a2a), 0.78, 2.45, -1.6)]);
  return { kerb, strip: box(2.04, 0.12, 1.1, 1.4), lamp: merge([...pole, ...arm(-1)]), lamp2: merge([...pole, ...arm(-1), ...arm(1)]), bench, boat, bush4: bush(4), bush6: bush(6), bush7: bush(7, 1.3, 1.5) };
}
