import * as THREE from 'three';
/** the real guns (made with tools/guns, files public/models/gun_*). `at` is the place in the side picture, in mm from the muzzle and from the lowest point, where the right hand holds;
 * `fore` where the left palm lies under the gun; `back` how far towards the shooter it may move; `bore` the height of the barrel. In the game a gun points down -z and the right hand is the origin */
const DEF = {
  ak: { at: [597, 158], fore: [290, 194], bore: 224, back: 380 }, m4: { at: [564, 148], fore: [305, 178], bore: 204, back: 360 }, m14: { at: [835, 110], fore: [450, 150], bore: 198, back: 580 },
  m7: { at: [666, 125], fore: [360, 153], bore: 182, back: 440 }, ump: { at: [384, 175], fore: [122, 206], bore: 240, back: 165 }, mp5: { at: [384, 150], fore: [135, 208], bore: 232, back: 195 },
  skorp: { at: [252, 113], fore: [82, 150], bore: 175, back: 100 }, mp40: { at: [546, 218], fore: [380, 224], bore: 307, back: 420 }, m1887: { at: [530, 60], fore: [215, 103], bore: 143, back: 300 },
  m10: { at: [705, 110], fore: [330, 128], bore: 187, back: 430 }, m590: { at: [715, 80], fore: [395, 94], bore: 140, back: 490 },
};
const KIT = {}, mm = (id, x, y) => [0, (y - DEF[id].at[1]) / 1000, (x - DEF[id].at[0]) / 1000];
/** file: length, height, then for the near and the far shape the numbers of points and faces, and their data */
export function loadGun(id, buf, map) {
  const d = new DataView(buf), L = d.getFloat32(0, true), H = d.getFloat32(4, true), lods = []; let o = 24;
  for (let i = 0; i < 2; i++) {
    const nv = d.getUint32(8 + i * 8, true), nf = d.getUint32(12 + i * 8, true), p = new Int16Array(buf, o, nv * 4), n = new Int8Array(buf, (o += nv * 8), nv * 4), uv = new Uint16Array(buf, (o += nv * 4), nv * 2), ix = new Uint16Array(buf, (o += nv * 4), nf * 3); o += nf * 6 + (nf % 2) * 2;
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3); for (let k = 0; k < nv; k++) { const [, y, z] = mm(id, p[k * 4] / 50 + L / 2, p[k * 4 + 1] / 50 + H / 2); P.set([-p[k * 4 + 2] / 50000, y, z], k * 3); N.set([-n[k * 4 + 2] / 127, n[k * 4 + 1] / 127, n[k * 4] / 127], k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); lods.push(g);
  }
  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; } KIT[id] = { lods, map, size: [L, H], mats: {} };
}
export const gunGeo = (id, lod = 0) => KIT[id].lods[lod];
/** gun skins are painted over the whole gun, following its length; the picture of the gun stays visible in them */
const PAINT = {
  bagh: 'float w = sin(p.y * 60. + sin(p.z * 26.) * 2.2) * .5 + p.z * 34.; c = mix(vec3(.80, .27, .03), vec3(.012, .009, .007), smoothstep(.15, .45, sin(w)));',
  padma: 'float w = p.z * 9. + sin(p.y * 40. + p.z * 22.) * .5; c = mix(vec3(.004, .025, .09), vec3(.01, .36, .45), .5 + .5 * sin(w)); c = mix(c, vec3(.75, .92, .86), smoothstep(.93, .99, sin(w)));',
  agun: 'float w = -p.z * 1.5 + sin(p.y * 46. + p.z * 30.) * .12 + sin(p.z * 70.) * .05; c = mix(vec3(.03, .004, .003), vec3(.75, .05, .01), smoothstep(-.1, .3, w)); c = mix(c, vec3(1., .5, .03), smoothstep(.35, .85, w));',
};
/** wood is told from steel and polymer by its colour; light and scratches in the picture also work as relief */
export function gunMaterial(id, skin) {
  const k = KIT[id], p = PAINT[skin] ? skin : 'std'; if (k.mats[p]) return k.mats[p]; const m = new THREE.MeshStandardMaterial({ map: k.map, bumpMap: k.map, bumpScale: 1.2 }); m.customProgramCacheKey = () => 'gun-' + p;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; float gWood, gLit;').replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 k = diffuseColor.rgb; gLit = k.g; gWood = smoothstep(.06, .22, (k.r - k.b) / (k.r + .02) - .25); diffuseColor.rgb *= mix(1.75, 1.15, gWood);
${PAINT[p] ? `vec3 p = vG, c; ${PAINT[p]} float l = dot(k, vec3(.3, .6, .1)); diffuseColor.rgb = c * (.45 + 1.1 * smoothstep(.0, .22, l)) + .12 * l; gWood = 0.;` : ''} }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.46, .58, gWood) - .12 * smoothstep(.1, .4, gLit);').replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(${PAINT[p] ? '.25' : '.55'}, 0., gWood);`);
  }; return (k.mats[p] = m);
}
export function makeGun(id, skin) { const m = new THREE.Mesh(gunGeo(id), gunMaterial(id, skin)), D = DEF[id]; m.castShadow = true; m.userData = { id, fore: new THREE.Vector3(...mm(id, ...D.fore)), muzzle: new THREE.Vector3(...mm(id, 0, D.bore)), slack: Math.max(0, Math.min(0.13, (D.back - D.fore[0]) / 1000 - 0.045)) }; return m; }
/** 0 near, 1 far */
export function detail(gun, lod) { const g = gunGeo(gun.userData.id, lod); if (gun.geometry !== g) gun.geometry = g; }
/** the gun from the side as a picture, for the screen: its own photograph cut out along its shape, a little brighter, with a light edge */
export function gunIcon(id, w = 150, h = 52) {
  const c = document.createElement('canvas'), W = (c.width = w * 2), H = (c.height = h * 2), g = c.getContext('2d'), { size: [L, T], map } = KIT[id], G = gunGeo(id), P = G.attributes.position, I = G.index, k = Math.min((W - 10) / L, (H - 10) / T), [ax, ay] = DEF[id].at, X = i => W / 2 + (P.getZ(i) * 1000 + ax - L / 2) * k, Y = i => H / 2 - (P.getY(i) * 1000 + ay - T / 2) * k;
  const shape = new Path2D(); for (let i = 0; i < I.count; i += 3) { const [q, r, s] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if ((X(r) - X(q)) * (Y(s) - Y(q)) - (X(s) - X(q)) * (Y(r) - Y(q)) <= 0) continue; shape.moveTo(X(q), Y(q)); shape.lineTo(X(r), Y(r)); shape.lineTo(X(s), Y(s)); shape.closePath(); }
  g.strokeStyle = '#e8ebe2'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(shape); g.globalCompositeOperation = 'source-over'; g.save(); g.clip(shape); g.fillStyle = '#777'; g.fillRect(0, 0, W, H); if (map) { g.imageSmoothingQuality = 'high'; g.drawImage(map.image, W / 2 - L * k / 2, H / 2 - T * k / 2, L * k, T * k); g.globalCompositeOperation = 'color-dodge'; g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, W, H); } g.restore(); return c.toDataURL();
}
