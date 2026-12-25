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
/** the magazines: where the gun is cut open (a line [x, y, x, y] in the side picture, everything below it), and how far back the magazine reaches */
export const MAGS = { ak: [[300, 180, 486, 180], 486], m4: [[360, 132, 485, 126], 485], m14: [[560, 134, 681, 127], 681], m7: [[460, 104, 592, 97], 592], ump: [[160, 182, 260, 173], 260], mp5: [[130, 186, 275, 167], 275], skorp: [[60, 141, 153, 132], 153], mp40: [[220, 216, 297, 216], 297] };
/** where shells go in, and for all guns where the left hand works the bolt */
const PORT = { m1887: [430, 84], m10: [520, 128], m590: [650, 92] }, BOLT = { ak: [470, 224], m4: [600, 226], m14: [690, 212], m7: [680, 215], ump: [180, 262], mp5: [130, 256], skorp: [90, 180], mp40: [345, 312], m1887: [560, 60], m10: [500, 196], m590: [395, 94] };
/** cuts a shape along a line through the side view; gives what is on the far side (n · p > d) and on the near side, and the edges of the cut */
function cut(T, nz, ny, d) {
  const A = [], B = [], rim = [], s = v => v[2] * nz + v[1] * ny - d, mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  for (const t of T) { const k = t.map(s), up = k.map(x => x > 0), n = up.filter(Boolean).length; if (n === 3) { A.push(t); continue; } if (!n) { B.push(t); continue; }
    const i = up.findIndex(u => u === (n === 1)), [a, b, c] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]], [ka, kb, kc] = [k[i], k[(i + 1) % 3], k[(i + 2) % 3]], p = mix(a, b, ka / (ka - kb)), q = mix(a, c, ka / (ka - kc)), [one, two] = n === 1 ? [A, B] : [B, A]; one.push([a, p, q]); two.push([p, b, c], [p, c, q]); rim.push([p, q]); }
  return [A, B, rim];
}
function pack(T) { const g = new THREE.BufferGeometry(), n = T.length * 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let i = 0; for (const t of T) for (const v of t) { P.set(v.slice(0, 3), i * 3); N.set(v.slice(3, 6), i * 3); U.set(v.slice(6), i++ * 2); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex([...Array(n).keys()]); return g; }
/** the gun without its magazine, the magazine, the dark hole it leaves and the top of the magazine with the first cartridges; made at the first loading */
function parts(id, lod) {
  const K = (KIT[id].open ||= []); if (K[lod]) return K[lod]; const g = gunGeo(id, lod), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index, v = i => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i)], T = []; for (let i = 0; i < I.count; i += 3) T.push([v(I.getX(i)), v(I.getX(i + 1)), v(I.getX(i + 2))]);
  const [[x0, y0, x1, y1], end] = MAGS[id], [, ay, az] = mm(id, x0, y0), [, by, bz] = mm(id, x1, y1), L = Math.hypot(by - ay, bz - az), nz = -(by - ay) / L, ny = (bz - az) / L, front = mm(id, x0, 0)[2], back = mm(id, end, 0)[2];
  const [up, low, rim] = cut(T, nz, ny, az * nz + ay * ny), [behind, rest] = cut(low, 1, 0, back), [mag, before] = cut(rest, 1, 0, front), edge = rim.flat().filter(p => p[2] < back && p[2] > front), min = k => Math.min(...edge.map(p => p[k])), max = k => Math.max(...edge.map(p => p[k])), z0 = min(2), z1 = max(2), w = max(0) - min(0), top = z => ay + ((by - ay) * (z - az)) / (bz - az), mid = new THREE.Vector3(0, top((z0 + z1) / 2), (z0 + z1) / 2);
  const q = new THREE.Vector3(); let n = 0; for (const t of mag) for (const p of t) if (p[1] < mid.y - 0.05 && p[1] > mid.y - 0.075) { q.z += p[2]; n++; } const axis = n ? new THREE.Vector3(0, -0.0625, q.z / n - mid.z).normalize() : new THREE.Vector3(0, -1, 0), W = w * 0.42, A = z0 + 0.003, B = z1 - 0.003;
  const hole = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([[-W, A], [W, A], [W, B], [-W, A], [W, B], [-W, B]].flatMap(([x, z]) => [x, top(z) - 0.0006, z]), 3)), len = z1 - z0;
  return (K[lod] = { body: pack([...up, ...behind, ...before]), mag: pack(mag), hole, axis, mid, len, w });
}
const HOLE = new THREE.MeshBasicMaterial({ color: 0x040404, side: THREE.DoubleSide }), TIN = new THREE.MeshStandardMaterial({ color: 0x34363a, metalness: 0.7, roughness: 0.45 }), BRASS = new THREE.MeshStandardMaterial({ color: 0xb8893a, metalness: 0.85, roughness: 0.32 }), RED = new THREE.MeshStandardMaterial({ color: 0xa31d14, roughness: 0.5 });
/** opens the gun for loading (its magazine becomes a part of its own, userData.mag) or closes it again */
export function openGun(gun, on, lod = 0) {
  const u = gun.userData; if (!on || !MAGS[u.id]) { if (u.mag) u.mag.visible = u.well.visible = false; const g = gunGeo(u.id, lod); if (gun.geometry !== g) gun.geometry = g; return; } const p = parts(u.id, lod);
  if (!u.mag) { u.mag = new THREE.Mesh(p.mag, gun.material); u.mag.castShadow = true; u.well = new THREE.Mesh(p.hole, HOLE); gun.add(u.mag, u.well);
    const lips = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.72, 0.03, p.len * 0.86), TIN), t = new THREE.Group(); lips.position.y = 0.008; t.add(lips); for (const [x, y] of [[-0.12, 0.024], [0.14, 0.0205]]) { const r = Math.min(0.0055, p.w * 0.24), c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, p.len * 0.5, 8).rotateX(Math.PI / 2), BRASS), b = new THREE.Mesh(new THREE.ConeGeometry(r * 0.75, p.len * 0.24, 8).rotateX(-Math.PI / 2), BRASS); c.position.set(x * p.w, y, p.len * 0.13); b.position.set(x * p.w, y, -p.len * 0.24); t.add(c, b); }
    t.position.copy(p.mid); t.rotation.x = Math.atan2(-p.axis.z, -p.axis.y); u.mag.add(t); }
  u.mag.visible = u.well.visible = true; u.mag.material = gun.material; u.mag.geometry = p.mag; u.well.geometry = p.hole; u.mag.userData = { axis: p.axis, hold: p.mid.clone().addScaledVector(p.axis, 0.075) }; gun.geometry = p.body;
}
/** a shotgun shell for the hand */
export function makeShell() { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.048, 10).rotateX(Math.PI / 2), RED), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0102, 0.0102, 0.014, 10).rotateX(Math.PI / 2), BRASS); b.position.z = 0.03; g.add(a, b); return g; }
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
export function makeGun(id, skin) { const m = new THREE.Mesh(gunGeo(id), gunMaterial(id, skin)), D = DEF[id]; m.castShadow = true; m.userData = { id, fore: new THREE.Vector3(...mm(id, ...D.fore)), muzzle: new THREE.Vector3(...mm(id, 0, D.bore)), port: PORT[id] && new THREE.Vector3(...mm(id, ...PORT[id])), bolt: new THREE.Vector3(...mm(id, ...BOLT[id])), slack: Math.max(0, Math.min(0.13, (D.back - D.fore[0]) / 1000 - 0.045)) }; return m; }
/** 0 near, 1 far */
export function detail(gun, lod) { if (gun.userData.mag?.visible) return; const g = gunGeo(gun.userData.id, lod); if (gun.geometry !== g) gun.geometry = g; }
/** the gun from the side as a picture, for the screen: its own photograph cut out along its shape, a little brighter, with a light edge */
export function gunIcon(id, w = 150, h = 52) {
  const c = document.createElement('canvas'), W = (c.width = w * 2), H = (c.height = h * 2), g = c.getContext('2d'), { size: [L, T], map } = KIT[id], G = gunGeo(id), P = G.attributes.position, I = G.index, k = Math.min((W - 10) / L, (H - 10) / T), [ax, ay] = DEF[id].at, X = i => W / 2 + (P.getZ(i) * 1000 + ax - L / 2) * k, Y = i => H / 2 - (P.getY(i) * 1000 + ay - T / 2) * k;
  const shape = new Path2D(); for (let i = 0; i < I.count; i += 3) { const [q, r, s] = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if ((X(r) - X(q)) * (Y(s) - Y(q)) - (X(s) - X(q)) * (Y(r) - Y(q)) <= 0) continue; shape.moveTo(X(q), Y(q)); shape.lineTo(X(r), Y(r)); shape.lineTo(X(s), Y(s)); shape.closePath(); }
  g.strokeStyle = '#e8ebe2'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(shape); g.globalCompositeOperation = 'source-over'; g.save(); g.clip(shape); g.fillStyle = '#777'; g.fillRect(0, 0, W, H); if (map) { g.imageSmoothingQuality = 'high'; g.drawImage(map.image, W / 2 - L * k / 2, H / 2 - T * k / 2, L * k, T * k); g.globalCompositeOperation = 'color-dodge'; g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, W, H); } g.restore(); return c.toDataURL();
}
