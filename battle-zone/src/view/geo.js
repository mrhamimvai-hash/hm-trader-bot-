import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** box whose texture keeps its real-world size; uv = metres / scale */
export function box(w, h, d, scale = 2, color) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)); uv.setXY(i, (x > 0.5 ? p.getZ(i) : p.getX(i)) / scale, (y > 0.5 ? p.getZ(i) : p.getY(i)) / scale); }
  return tint(g, color);
}
export function tint(g, color = 0xffffff) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
export const merge = list => { const mixed = list.some(g => !g.index); return mergeGeometries(mixed ? list.map(g => (g.index ? g.toNonIndexed() : g)) : list); };
export const cyl = (r0, r1, h, s = 10, color) => tint(new THREE.CylinderGeometry(r0, r1, h, s), color);

/** foliage must be lit from its outline, not from which side of the card we see; the sun shines through it (`glow`), and thin leaves do not vanish far away */
export function softFoliage(mat, sway, glow = 1) {
  const u = { time: { value: 0 } };
  mat.onBeforeCompile = s => {
    s.uniforms.time = u.time;
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
      { vec2 px = vMapUv * vec2(textureSize(map, 0)); float mip = max(0., .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); diffuseColor.a *= 1. + mip * .22; }
      #endif`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .3; material.specularColorBlended *= .3; material.specularF90 = .12;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * .10;
      #if NUM_DIR_LIGHTS > 0
      { vec3 sd = directionalLights[0].direction; float back = pow(max(dot(-normalize(vViewPosition), sd), 0.), 3.), thin = max(dot(-normal, sd), 0.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., 1.02, .42) * directionalLights[0].color * (.03 + back * .20 + thin * .05) * ${glow.toFixed(2)}; }
      #endif`);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { float ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .9; float a = ${sway}; transformed.x += (sin(time * 1.7 + ph + position.y) + sin(time * 4.1 + ph * 2. + position.x * 2.) * .35) * a; transformed.z += cos(time * 1.3 + ph + position.x) * a * .7; }
      #endif`);
  };
  mat.userData.time = u.time; return mat;
}
