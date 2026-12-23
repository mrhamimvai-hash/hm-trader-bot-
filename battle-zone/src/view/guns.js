import * as THREE from 'three';
import { box, cyl, put, merge, tint } from './geo.js';
const D = 0x23262a, G = 0x3b4046, K = 0x141618, W = 0x7a4a26;
const pipe = (r, l, z, y, c = D) => put(cyl(r, r, l, 12, c), 0, y, z, Math.PI / 2);
const b = (w, h, d, x, y, z, c, rx = 0) => put(box(w, h, d, 1, c), x, y, z, rx);
/** guns point down -z; the origin is where the right hand holds; fore = where the left hand holds */
const DEF = {
  ar: { fore: [0, 0.03, -0.36], muzzle: [0, 0.075, -0.78], parts: () => [
    b(0.05, 0.085, 0.3, 0, 0.06, -0.08, D), b(0.044, 0.03, 0.26, 0, 0.115, -0.09, G), b(0.052, 0.058, 0.25, 0, 0.07, -0.35, W), b(0.04, 0.012, 0.22, 0, 0.106, -0.35, K), pipe(0.012, 0.34, -0.6, 0.075), pipe(0.018, 0.07, -0.76, 0.075, K), pipe(0.009, 0.2, -0.5, 0.108, G),
    b(0.012, 0.05, 0.02, 0, 0.115, -0.66, K), b(0.036, 0.11, 0.045, 0, -0.035, 0.0, W, 0.3), b(0.03, 0.1, 0.055, 0, -0.03, -0.17, K, -0.1), b(0.03, 0.1, 0.055, 0, -0.115, -0.2, K, -0.38), b(0.042, 0.06, 0.12, 0, 0.055, 0.12, D), b(0.04, 0.09, 0.17, 0, 0.03, 0.25, W, 0.12), b(0.044, 0.115, 0.02, 0, 0.018, 0.335, K, 0.1),
    b(0.04, 0.042, 0.09, 0, 0.16, -0.08, K), b(0.028, 0.03, 0.004, 0, 0.162, -0.127, 0xb03020), b(0.006, 0.03, 0.05, 0, -0.005, -0.06, K)] },
  sg: { fore: [0, 0.03, -0.42], muzzle: [0, 0.085, -0.82], parts: () => [
    b(0.05, 0.085, 0.24, 0, 0.055, -0.07, G), pipe(0.017, 0.62, -0.5, 0.085), pipe(0.02, 0.5, -0.44, 0.042, K), put(cyl(0.034, 0.034, 0.2, 12, W), 0, 0.042, -0.42, Math.PI / 2), b(0.036, 0.1, 0.05, 0, -0.02, 0.04, W, 0.45), b(0.042, 0.095, 0.27, 0, 0.012, 0.2, W, 0.16), b(0.046, 0.12, 0.02, 0, -0.012, 0.335, K, 0.14), b(0.008, 0.012, 0.012, 0, 0.108, -0.79, 0xd8c060),
    ...[0, 1, 2, 3].map(i => put(cyl(0.011, 0.011, 0.055, 8, 0xa02820), 0.034, 0.055, -0.14 + i * 0.03))] },
  sr: { fore: [0, 0.035, -0.4], muzzle: [0, 0.085, -1.12], parts: () => [
    b(0.052, 0.07, 0.5, 0, 0.035, -0.2, 0x46523a), b(0.044, 0.045, 0.3, 0, 0.085, -0.08, D), pipe(0.014, 0.75, -0.62, 0.085), pipe(0.022, 0.12, -1.06, 0.085, K), b(0.036, 0.1, 0.05, 0, -0.03, 0.03, 0x46523a, 0.35), b(0.044, 0.1, 0.27, 0, 0.012, 0.2, 0x46523a, 0.1), b(0.04, 0.03, 0.14, 0, 0.082, 0.17, 0x3a4430), b(0.048, 0.13, 0.02, 0, 0, 0.34, K, 0.08),
    pipe(0.021, 0.3, -0.08, 0.155, K), pipe(0.03, 0.08, -0.24, 0.155, K), pipe(0.027, 0.06, 0.08, 0.155, K), b(0.02, 0.05, 0.03, 0, 0.125, -0.02, K), b(0.02, 0.05, 0.03, 0, 0.125, -0.15, K), b(0.034, 0.07, 0.09, 0, -0.02, -0.16, K), put(cyl(0.006, 0.006, 0.07, 6, G), 0.045, 0.08, 0.03, 0, 0, 1.2), put(tint(new THREE.SphereGeometry(0.013, 8, 6), K), 0.078, 0.067, 0.03),
    put(cyl(0.006, 0.006, 0.24, 6, K), 0.03, 0.0, -0.56, 1.4, 0, 0.1), put(cyl(0.006, 0.006, 0.24, 6, K), -0.03, 0.0, -0.56, 1.4, 0, -0.1)] },
  smg: { fore: [0, 0.03, -0.24], muzzle: [0, 0.07, -0.46], parts: () => [
    b(0.05, 0.075, 0.3, 0, 0.06, -0.1, D), b(0.044, 0.02, 0.28, 0, 0.105, -0.1, K), b(0.046, 0.05, 0.15, 0, 0.062, -0.29, G), pipe(0.02, 0.12, -0.4, 0.07, K), pipe(0.012, 0.05, -0.46, 0.07, G), b(0.036, 0.11, 0.045, 0, -0.03, 0.01, K, 0.22), b(0.028, 0.17, 0.042, 0, -0.06, -0.15, K, 0.06), b(0.03, 0.02, 0.046, 0, -0.147, -0.156, G, 0.06),
    b(0.012, 0.012, 0.2, 0.018, 0.085, 0.14, G), b(0.012, 0.012, 0.2, -0.018, 0.085, 0.14, G), b(0.044, 0.11, 0.018, 0, 0.05, 0.245, K, 0.06), b(0.03, 0.026, 0.05, 0, 0.13, -0.05, K), b(0.02, 0.018, 0.004, 0, 0.133, -0.077, 0x2f9c52), b(0.03, 0.06, 0.028, 0, 0.012, -0.32, K, -0.15), b(0.006, 0.03, 0.045, 0, 0, -0.055, K)] },
  dm: { fore: [0, 0.03, -0.4], muzzle: [0, 0.08, -0.96], parts: () => [
    b(0.05, 0.08, 0.34, 0, 0.06, -0.1, 0x6b5f45), b(0.042, 0.022, 0.5, 0, 0.112, -0.2, K), b(0.05, 0.055, 0.32, 0, 0.066, -0.42, 0x6b5f45), ...[0, 1, 2, 3].map(i => b(0.053, 0.018, 0.04, 0, 0.07, -0.32 - i * 0.065, K)), pipe(0.013, 0.34, -0.74, 0.08), pipe(0.021, 0.1, -0.92, 0.08, K), b(0.036, 0.11, 0.045, 0, -0.035, 0.02, K, 0.28), b(0.032, 0.1, 0.07, 0, -0.03, -0.17, K, -0.06),
    b(0.04, 0.05, 0.12, 0, 0.055, 0.13, D), b(0.042, 0.1, 0.17, 0, 0.032, 0.25, 0x6b5f45, 0.06), b(0.036, 0.022, 0.12, 0, 0.096, 0.23, K), b(0.044, 0.125, 0.02, 0, 0.022, 0.34, K, 0.05), pipe(0.017, 0.17, -0.08, 0.165, K), pipe(0.025, 0.05, -0.18, 0.165, K), pipe(0.022, 0.04, 0.02, 0.165, K), b(0.02, 0.04, 0.03, 0, 0.136, -0.12, K), b(0.02, 0.04, 0.03, 0, 0.136, -0.03, K), b(0.006, 0.03, 0.05, 0, -0.005, -0.05, K)] },
  lmg: { fore: [0, 0.03, -0.38], muzzle: [0, 0.085, -0.94], parts: () => [
    b(0.066, 0.1, 0.4, 0, 0.06, -0.12, D), b(0.06, 0.03, 0.3, 0, 0.122, -0.1, G), b(0.062, 0.062, 0.24, 0, 0.055, -0.43, G), pipe(0.02, 0.42, -0.72, 0.085, K), pipe(0.028, 0.09, -0.9, 0.085, G), pipe(0.011, 0.3, -0.6, 0.042, D), b(0.12, 0.13, 0.13, 0, -0.055, -0.17, 0x4b5a34), b(0.124, 0.02, 0.134, 0, 0.012, -0.17, 0x39462a), ...[0, 1, 2, 3, 4].map(i => put(cyl(0.008, 0.008, 0.06, 6, 0xd9b84a), -0.045 - i * 0.006, 0.075 - i * 0.016, -0.17, Math.PI / 2)),
    b(0.038, 0.11, 0.048, 0, -0.035, 0.03, K, 0.3), b(0.05, 0.1, 0.24, 0, 0.035, 0.2, K, 0.08), b(0.054, 0.13, 0.022, 0, 0.025, 0.325, G, 0.06), b(0.018, 0.02, 0.15, 0, 0.17, -0.2, K), b(0.018, 0.05, 0.02, 0, 0.145, -0.27, K), b(0.018, 0.05, 0.02, 0, 0.145, -0.13, K), put(cyl(0.007, 0.007, 0.26, 6, K), 0.035, -0.03, -0.7, 1.35, 0, 0.12), put(cyl(0.007, 0.007, 0.26, 6, K), -0.035, -0.03, -0.7, 1.35, 0, -0.12), b(0.012, 0.045, 0.02, 0, 0.125, -0.84, K)] },
};
export const gunMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.42 });
/** gun skins are painted over the whole gun, following its length */
const PAINT = {
  bagh: 'float w = sin(p.y * 60. + sin(p.z * 26.) * 2.2) * .5 + p.z * 34.; c = mix(vec3(.80, .27, .03), vec3(.012, .009, .007), smoothstep(.15, .45, sin(w)));',
  padma: 'float w = p.z * 9. + sin(p.y * 40. + p.z * 22.) * .5; c = mix(vec3(.004, .025, .09), vec3(.01, .36, .45), .5 + .5 * sin(w)); c = mix(c, vec3(.75, .92, .86), smoothstep(.93, .99, sin(w)));',
  agun: 'float w = -p.z * 1.5 + sin(p.y * 46. + p.z * 30.) * .12 + sin(p.z * 70.) * .05; c = mix(vec3(.03, .004, .003), vec3(.75, .05, .01), smoothstep(-.1, .3, w)); c = mix(c, vec3(1., .5, .03), smoothstep(.35, .85, w));',
};
const paints = {};
function paint(skin) {
  if (!PAINT[skin]) return gunMaterial; if (paints[skin]) return paints[skin]; const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.34 }); m.customProgramCacheKey = () => 'gun-' + skin;
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 p = vG, c; ${PAINT[skin]} float dark = step(max(vColor.r, max(vColor.g, vColor.b)), .0095); diffuseColor.rgb = mix(c, diffuseColor.rgb, dark * .9); }`); };
  return (paints[skin] = m);
}
/** white side view of a gun, for the screen */
export function gunIcon(id, w = 150, h = 52) { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'), G = gunGeo(id), p = G.attributes.position, n = G.index ? G.index.count : p.count; G.computeBoundingBox(); const b = G.boundingBox, k = Math.min((c.width - 8) / (b.max.z - b.min.z), (c.height - 8) / (b.max.y - b.min.y)), X = i => c.width / 2 + ((b.min.z + b.max.z) / 2 - p.getZ(i)) * -k, Y = i => c.height / 2 + ((b.min.y + b.max.y) / 2 - p.getY(i)) * k; g.fillStyle = '#eef1e6'; g.strokeStyle = '#eef1e6'; g.beginPath(); for (let i = 0; i < n; i += 3) { const [q, r, s] = [0, 1, 2].map(j => (G.index ? G.index.getX(i + j) : i + j)); g.moveTo(X(q), Y(q)); g.lineTo(X(r), Y(r)); g.lineTo(X(s), Y(s)); g.closePath(); } g.fill('nonzero'); g.stroke(); return c.toDataURL(); }
const cache = {};
export const gunGeo = id => (cache[id] ||= merge(DEF[id].parts()));
export function makeGun(id, skin) { const m = new THREE.Mesh(gunGeo(id), paint(skin)); m.castShadow = true; m.userData = { fore: new THREE.Vector3(...DEF[id].fore), muzzle: new THREE.Vector3(...DEF[id].muzzle) }; return m; }
