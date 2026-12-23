import * as THREE from 'three';
import { HALF, N } from '../sim/world.js';
import { rng, noise2, smooth, clamp } from '../sim/rng.js';
import { box, cyl, tint, put, merge, softFoliage } from './geo.js';
import { makeWater } from './env.js';

const M = 512;
/** everything that never moves: ground, sea, houses, trees, rocks, grass */
export function buildWorldView(scene, world, tex, quality) {
  const rnd = rng(77), nz = noise2(5), ticks = [];
  const mask = makeMask(world, nz);
  scene.add(terrain(world, mask.texture, tex));
  ticks.push(makeWater(scene, mask.depth, tex.n_rough));
  buildings(scene, world, tex, quality);
  props(scene, world, tex, rnd);
  const fol = trees(scene, world, tex, rnd);
  const grass = makeGrass(scene, world, mask, tex, quality); fol.push(grass.mat);
  signs(scene, world);
  return { mask, update(t, p) { for (const f of ticks) f(t); for (const m of fol) m.userData.time.value = t; grass.update(p); } };
}

function makeMask(world, nz) {
  const a = new Uint8Array(M * M * 4), d = new Uint8Array(M * M * 4);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = ((i + 0.5) / M) * HALF * 2 - HALF, z = ((j + 0.5) / M) * HALF * 2 - HALF, y = world.height(x, z), k = (j * M + i) * 4, n = nz(x / 7, z / 7, 3) - 0.5, big = nz(x / 34 + 5, z / 34, 3);
    const slope = Math.hypot(world.height(x + 1.5, z) - world.height(x - 1.5, z), world.height(x, z + 1.5) - world.height(x, z - 1.5)) / 3;
    let dirt = smooth(3.1, 1.5, world.roadDist(x, z) + n * 2.4);
    for (const p of world.places) if (p !== world.field) dirt = Math.max(dirt, smooth(17, 9, Math.hypot(x - p.x, z - p.z) + n * 12) * 0.9);
    for (const h of world.houses) { const q = Math.hypot(x - h.x, z - h.z); if (q < 12) dirt = Math.max(dirt, smooth(8.5, 5, q + n * 5) * 0.85); }
    dirt = Math.max(dirt, smooth(0.62, 0.74, big + n * 0.25) * 0.55);
    a[k] = dirt * 255; a[k + 1] = smooth(2.3, 1.35, y + n * 1.3) * 255; a[k + 2] = smooth(0.55, 0.85, slope + n * 0.2) * 255; a[k + 3] = big * 255;
    d[k] = clamp(((y + 6) / 16) * 255, 0, 255); d[k + 3] = 255;
  }
  const mk = b => { const t = new THREE.DataTexture(b, M, M); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { data: a, texture: mk(a), depth: mk(d), at(x, z, c) { const i = clamp(Math.floor(((x + HALF) / (HALF * 2)) * M), 0, M - 1), j = clamp(Math.floor(((z + HALF) / (HALF * 2)) * M), 0, M - 1); return a[(j * M + i) * 4 + c] / 255; } };
}

function terrain(world, mask, tex) {
  const g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, world.heights[i]); g.computeVertexNormals();
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 3, p.getZ(i) / 3);
  const mat = new THREE.MeshStandardMaterial({ map: tex.grass, normalMap: tex.n_ground, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.95 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { mk: { value: mask }, tD: { value: tex.dirt }, tS: { value: tex.sand }, tR: { value: tex.rock } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; uniform sampler2D mk, tD, tS, tR; float wetK;')
      .replace('#include <map_fragment>', `
        vec2 q = vP.xz; vec4 k = texture2D(mk, q / 480. + .5);
        vec3 g1 = texture2D(map, q / 3.1).rgb, g2 = texture2D(map, q.yx / 13.7).rgb, gr = g1 * (g2 / vec3(.10, .13, .035)) * .62; gr = mix(gr, g1, .4) * 1.5;
        gr = mix(gr, gr * vec3(1.75, 1.35, .95), smoothstep(.42, .72, k.a) * .7);
        vec3 di = texture2D(tD, q / 3.7).rgb * (.65 + .7 * texture2D(tD, q.yx / 17.).g * 3.2), sa = texture2D(tS, q / 4.3).rgb * (.7 + .5 * texture2D(tS, q / 19.).g), ro = texture2D(tR, vec2(q.x + q.y, vP.y * 1.4) / 5.).rgb;
        float bl = dot(g1, vec3(3.2)); float kd = smoothstep(.25, .75, k.r + (bl - .45) * -.28), wet = smoothstep(.7, 1., k.r) * smoothstep(.10, .045, texture2D(tD, q / 9.).g);
        vec3 col = mix(gr, di, kd); col = mix(col, ro, k.b); col = mix(col, sa, k.g); col *= mix(1., .52, smoothstep(.5, .02, vP.y)); col *= 1. - wet * .45; wetK = max(wet, smoothstep(.45, .1, vP.y));
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .55, wetK);');
  };
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o });
const TIN = [0x7fa3a0, 0x9fb08c, 0xa98d72, 0x7c97b5, 0xb9b3a4], PLASTER = [0xd8c9a0, 0xc4d1c2, 0xd9b59b, 0xbfcbd4];

function buildings(scene, world, tex, quality) {
  const parts = { tin: [], plaster: [], brick: [], roof: [], planks: [], concrete: [] };
  const at = (g, h, lx, y, lz, rx = 0, ry = 0) => { put(g, lx, y, lz, rx, ry); return put(g, h.x, h.y, h.z, 0, h.rot); };
  for (const o of world.obstacles) {
    if (o.type !== 'box' || !['wall', 'roof', 'parapet', 'stair', 'lowwall'].includes(o.kind)) continue;
    const h = o.house, g = box(o.hx * 2, o.y1 - o.y0, o.hz * 2, o.kind === 'wall' && o.style === 'tin' ? 2.4 : 2.6, h && o.kind === 'wall' ? (o.style === 'tin' ? TIN : PLASTER)[Math.floor(h.tint * 3.99)] : 0xffffff);
    put(g, o.x, (o.y0 + o.y1) / 2, o.z, 0, o.rot);
    if (o.kind === 'wall') parts[o.style === 'tin' ? 'tin' : h.tint < 0.35 ? 'brick' : 'plaster'].push(o.style !== 'tin' && h.tint < 0.35 ? tint(g, 0xd0c8c0) : g);
    else if (o.kind === 'roof') parts[o.style === 'tin' ? 'planks' : 'concrete'].push(g); else if (o.kind === 'lowwall') parts.brick.push(g); else parts.concrete.push(g);
  }
  for (const h of world.houses) {
    const { hx, hz } = h; parts.concrete.push(at(box(hx * 2 + 0.5, 0.5, hz * 2 + 0.5, 2.6, h.style === 'tin' ? 0xa98a68 : 0xffffff), h, 0, -0.21, 0)); // plinth
    const frame = (x, z, w, hh, y, ry) => { for (const q of [-1, 1]) parts.planks.push(at(box(0.09, hh, 0.36, 1.4, 0xb58e62), h, x + (ry ? 0 : q * w), y, z + (ry ? q * w : 0), 0, ry)); for (const q of [-1, 1]) if (hh < 2 || q > 0) parts.planks.push(at(box(ry ? 0.36 : w * 2, 0.09, ry ? w * 2 : 0.36, 1.4, 0xb58e62), h, x, y + (q * hh) / 2, z)); };
    frame(0, hz, 0.75, 2.15, 1.08, 0); frame(0, -hz, 0.65, 1, 1.5, 0); for (const q of [-1, 1]) { frame(q * (hx - 0.14), 0, 0.65, 1, 1.5, Math.PI / 2); parts.planks.push(at(box(0.05, 0.05, 1.3, 1), h, q * (hx - 0.14), 1.5, 0)); }
    parts.planks.push(at(box(0.72, 2.05, 0.05, 1.5, h.tint > 0.5 ? 0x4f8a78 : 0x9b6a48), h, -1.05, 1.05, hz + 0.42, 0, -1.15)); // open door leaf
    if (h.style === 'tin') { // gable roof
      const rise = 1.45, over = 0.75, run = hz + over, L = Math.hypot(run, rise), a = Math.atan2(rise, run), red = h.tint > 0.55;
      for (const q of [-1, 1]) { const g = box(hx * 2 + 1.5, 0.05, L, 2.4, red ? 0xb77a60 : 0xb4bcc0), uv = g.attributes.uv; put(g, 0, 2.86 + rise / 2, (q * run) / 2, q * a, 0); put(g, h.x, h.y, h.z, 0, h.rot); parts.roof.push(g); }
      const s = new THREE.BufferGeometry(), v = [], u = []; for (const q of [-1, 1]) { const x = q * hx, T = [[x, 2.9, -hz], [x, 2.9, hz], [x, 2.86 + rise * (hz / run) + 0.25, 0]]; if (q < 0) T.reverse(); for (const p of T) { v.push(...p); u.push(p[2] / 2.4, p[1] / 2.4); } }
      s.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); s.computeVertexNormals(); tint(s, TIN[Math.floor(h.tint * 3.99)]); put(s, h.x, h.y, h.z, 0, h.rot); parts.tin.push(s);
      for (const q of [-1, 1]) { const w = at(cyl(0.07, 0.08, 2.9, 8, 0x9c7a50), h, q * (hx + 0.4), 1.4, hz + 0.45); parts.planks.push(w); } // veranda posts
    }
  }
  const mats = { tin: std({ map: tex.tin, metalness: 0.35, roughness: 0.55, side: THREE.DoubleSide }), roof: std({ map: tex.tin, metalness: 0.4, roughness: 0.5 }), plaster: std({ map: tex.plaster, normalMap: tex.n_rough, normalScale: new THREE.Vector2(0.25, 0.25) }), brick: std({ map: tex.brick, normalMap: tex.n_rough, normalScale: new THREE.Vector2(0.5, 0.5) }), planks: std({ map: tex.planks }), concrete: std({ map: tex.concrete, normalMap: tex.n_ground, normalScale: new THREE.Vector2(0.3, 0.3) }) };
  for (const k in parts) if (parts[k].length) { const m = new THREE.Mesh(merge(parts[k]), mats[k]); m.castShadow = m.receiveShadow = true; scene.add(m); }
}

/** repeated objects, grouped by area so that groups out of sight (or out of the shadow box) are skipped */
function instanced(scene, geo, mat, list, place) {
  const areas = new Map(); for (const o of list) { const k = Math.floor((o.x + HALF) / 60) * 99 + Math.floor((o.z + HALF) / 60); if (!areas.has(k)) areas.set(k, []); areas.get(k).push(o); }
  for (const l of areas.values()) group(scene, geo, mat, l, place);
}
function group(scene, geo, mat, list, place, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D();
  list.forEach((o, i) => { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.setScalar(1); place(d, o, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m);
}

export function crateGeo() { const g = [box(0.94, 0.94, 0.94, 0.9, 0xd9c2a0)]; for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) g.push(put(box(0.1, 1, 0.1, 0.9, 0x9c8468), a, 0, b), put(box(1, 0.1, 0.1, 0.9, 0x9c8468), 0, a, b), put(box(0.1, 0.1, 1, 0.9, 0x9c8468), a, b, 0)); return merge(g); }

function props(scene, world, tex, rnd) {
  const of = k => world.obstacles.filter(o => o.kind === k);
  instanced(scene, crateGeo(), std({ map: tex.planks }), of('crate'), (d, o) => { d.position.set(o.x, o.y1 - o.hx, o.z); d.rotation.y = o.rot; d.scale.setScalar(o.hx * 2); });
  const pts = [[0, 3.5], [0.35, 3.25], [0.9, 2.6], [1.45, 1.7], [1.6, 0.9], [1.38, -0.1]].reverse().map(p => new THREE.Vector2(...p)), hay = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(20), 24), uv = hay.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 2.4);
  instanced(scene, merge([tint(hay), put(cyl(0.05, 0.05, 1, 6, 0x6b4d30), 0, 3.6, 0)]), std({ map: tex.hay, normalMap: tex.n_rough, roughness: 1 }), of('hay'), (d, o) => { d.position.set(o.x, o.y1 - 2.7, o.z); d.rotation.y = o.x; });
  const rock = new THREE.IcosahedronGeometry(1, 4), p = rock.attributes.position, nz = noise2(9), u = rock.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + nz(x * 1.3 + 4, z * 1.3 + y * 1.7, 4) * 0.62; p.setXYZ(i, x * k, Math.min(y * k, 0.82 + x * 0.08), z * k); u.setXY(i, x + y * 0.6, z + y * 0.6); }
  const rg = smoothNormals(rock); instanced(scene, tint(rg), std({ map: tex.rock, normalMap: tex.n_rock, normalScale: new THREE.Vector2(1.1, 1.1) }), of('rock'), (d, o) => { d.position.set(o.x, o.y1 - o.r * 0.95, o.z); d.rotation.y = o.turn; d.scale.setScalar(o.r * 1.12); });
  // tea bushes
  const cards = []; const r = rng(3); for (let i = 0; i < 46; i++) { const side = r(), x = (r() - 0.5) * 1.05, z = (r() - 0.5) * 5.5, top = side < 0.55; const q = top ? put(new THREE.PlaneGeometry(1, 1), x, 0.8 + r() * 0.12, z, -Math.PI / 2 + (r() - 0.5) * 0.9, 0, r() * 6) : put(new THREE.PlaneGeometry(1, 0.95), r() < 0.5 ? -0.55 : 0.55, 0.42, z, 0, Math.PI / 2 + (r() - 0.5), r() * 6); up(q, 0, -0.4, 0, 0.5); cards.push(tint(q)); }
  const tea = std({ map: tex.leaves, alphaTest: 0.45, side: THREE.DoubleSide, color: 0xb8cf9a }); instanced(scene, merge(cards), softFoliage(tea, '0.0'), of('tea'), (d, o) => d.position.set(o.x, o.y1 - 0.85, o.z)); instanced(scene, box(0.95, 1.2, 5.6, 1, 0x1c2a10), std({}), of('tea'), (d, o) => d.position.set(o.x, o.y1 - 0.75, o.z));
}
function smoothNormals(g) { // average normals of points that share a position
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, m = new Map(), key = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), v = m.get(k) || new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); m.set(k, v); } for (const v of m.values()) v.normalize(); for (let i = 0; i < p.count; i++) { const v = m.get(key(i)); n.setXYZ(i, v.x, v.y, v.z); } return g;
}
/** make card normals point away from a centre, so a crown is shaded like one round volume */
function up(g, cx, cy, cz, lift = 0) { const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - cx, p.getY(i) - cy, p.getZ(i) - cz).normalize(); v.y += lift; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; }

function limb(points, r0, r1, seg = 8) { // tapered tube along a curve
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n = points.length * 3, g = new THREE.TubeGeometry(c, n, 1, seg), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength();
  for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), k = r0 + (r1 - r0) * (i / n); for (let j = 0; j <= seg; j++) { const q = i * (seg + 1) + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k); uv.setXY(q, (j / seg) * 2, (i / n) * L * 0.6); } } return tint(g);
}
function mangoTree(seed) {
  const r = rng(seed), wood = [limb([[0, -0.8, 0], [0.05, 1, 0.03], [-0.05, 2.2, 0.05], [0.05, 3.4, 0]], 0.42, 0.24, 10)], leaf = [], blobs = [[0, 5.6, 0, 1.7]];
  wood[0].attributes.position.setY(0, wood[0].attributes.position.getY(0));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r() * 0.6, d = 1.7 + r() * 0.7, h = 4 + r() * 1.3; wood.push(limb([[0, 2.2 + r() * 0.8, 0], [Math.cos(a) * d * 0.5, h - 0.9, Math.sin(a) * d * 0.5], [Math.cos(a) * d, h, Math.sin(a) * d]], 0.16, 0.05, 6)); blobs.push([Math.cos(a) * d, h + 0.2, Math.sin(a) * d, 1.15 + r() * 0.4]); }
  for (const [x, y, z, s] of blobs) for (let i = 0; i < 15; i++) { const a = r() * 6.28, b = Math.acos(1 - 1.75 * r()), q = put(new THREE.PlaneGeometry(1.75, 1.75), x + Math.cos(a) * Math.sin(b) * s * 0.8, y + Math.cos(b) * s * 0.7, z + Math.sin(a) * Math.sin(b) * s * 0.8, r() * 6, r() * 6, r() * 6); up(q, 0, 3.4, 0, 0.15); const k = 0.62 + 0.38 * clamp((y + Math.cos(b) * s - 3.4) / 3, 0, 1); leaf.push(tint(q, new THREE.Color(k, k, k * 0.95))); }
  return [merge(wood), merge(leaf)];
}
function palmTree() {
  const r = rng(12), wood = [limb([[0, -0.8, 0], [0.02, 1.8, 0], [0.12, 4.4, 0.04], [0.42, 7, 0.1]], 0.23, 0.13, 8)], leaf = []; const top = [0.42, 7, 0.1];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, L = 3.1 + r() * 0.5, rise = 0.9 - (i / 15) * 1.25, g = new THREE.PlaneGeometry(L, 0.95, 7, 2), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const t = p.getX(k) / L + 0.5, s = p.getY(k); p.setXYZ(k, Math.sin(t * 1.35) * L * 0.75 + 0.08, rise * t * 1.7 - t * t * 2.3 - Math.abs(s) * 0.55 * t, s * (1 - t * 0.2)); }
    put(g, ...top, 0, a, 0); up(g, top[0], 5.6, top[2], 0.3); leaf.push(tint(g));
  }
  for (let i = 0; i < 5; i++) wood.push(put(tint(new THREE.SphereGeometry(0.15, 8, 6), 0x9aa050), top[0] + Math.cos(i * 1.3) * 0.24, 6.82, top[2] + Math.sin(i * 1.3) * 0.24)); return [merge(wood), merge(leaf)];
}
function bambooClump() {
  const r = rng(21), wood = [], leaf = []; for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = r() * 0.55, x = Math.cos(a) * d, z = Math.sin(a) * d, ox = x * 2.6 + (r() - 0.5), oz = z * 2.6 + (r() - 0.5), h = 5.5 + r() * 2.5; wood.push(limb([[x, -0.6, z], [x * 1.2, h * 0.5, z * 1.2], [x + ox, h, z + oz]], 0.055, 0.02, 5)); for (let k = 0; k < 6; k++) { const t = 0.45 + r() * 0.55; const q = put(new THREE.PlaneGeometry(1.5, 1.5), x + ox * t * t + (r() - 0.5) * 0.9, h * t, z + oz * t * t + (r() - 0.5) * 0.9, r() * 6, r() * 6, r() * 6); up(q, 0, 3, 0, 0.3); leaf.push(tint(q)); } } return [merge(wood), merge(leaf)];
}
function trees(scene, world, tex) {
  const all = world.obstacles.filter(o => o.kind === 'tree'), of = (s, f = () => true) => all.filter((o, i) => o.species === s && f(i)), out = [];
  const bark = std({ map: tex.bark, normalMap: tex.n_bark, normalScale: new THREE.Vector2(0.9, 0.9) }), cane = std({ color: 0x9aa35a, roughness: 0.6 });
  const card = (map, color, sway) => { const m = softFoliage(std({ map, alphaTest: 0.42, side: THREE.DoubleSide, color, roughness: 0.75 }), sway); out.push(m); return m; };
  const at = (d, o) => { d.position.set(o.x, o.y0 + 1, o.z); d.rotation.y = o.turn; d.scale.setScalar(o.size); };
  const mango = card(tex.leaves, 0xdfe8c8, '.012 * max(position.y - 3., 0.)');
  [mangoTree(1), mangoTree(2)].forEach(([w, l], k) => { const list = of('mango', i => i % 2 === k); instanced(scene, w, bark, list, at); instanced(scene, l, mango, list, at); });
  let [w, l] = palmTree(); instanced(scene, w, bark, of('palm'), at); instanced(scene, l, card(tex.palm, 0xf0f2d0, '.03 * max(position.y - 4.5, 0.)'), of('palm'), at);
  [w, l] = bambooClump(); instanced(scene, w, cane, of('bamboo'), at); instanced(scene, l, card(tex.bamboo, 0xe6ecc4, '.02 * position.y'), of('bamboo'), at);
  return out;
}

/** a carpet of grass that follows the player; every blade has a fixed place in the world */
function makeGrass(scene, world, mask, tex, quality) {
  const R = quality.grassRange, S = quality.grassStep, side = Math.ceil((R * 2) / S), max = side * side, quads = [0, 1].map(k => { const g = put(new THREE.PlaneGeometry(1, 0.62), 0, 0.28, 0, 0, (k * Math.PI) / 2); const n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0); return tint(g); });
  const mat = softFoliage(std({ map: tex.tuft, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 }), '.09 * max(position.y, 0.)'), m = new THREE.InstancedMesh(merge(quads), mat, max); m.receiveShadow = true; m.frustumCulled = false; m.count = 0; if (S < 90) scene.add(m);
  const c = new THREE.Color(), d = new THREE.Object3D(), hash = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }; let ci = 1e9, cj = 1e9;
  const inHouse = (x, z) => world.houses.some(h => Math.hypot(x - h.x, z - h.z) < 6.3);
  return { mat, update(p) {
    const i0 = Math.round(p.x / 4), j0 = Math.round(p.z / 4); if (i0 === ci && j0 === cj) return; ci = i0; cj = j0; let n = 0; const bi = Math.round((i0 * 4) / S), bj = Math.round((j0 * 4) / S), h = side >> 1;
    for (let j = -h; j < h; j++) for (let i = -h; i < h; i++) {
      const a = bi + i, b = bj + j, x = (a + hash(a, b, 1) - 0.5) * S, z = (b + hash(a, b, 2) - 0.5) * S, dd = Math.hypot(x - i0 * 4, z - j0 * 4); if (dd > R) continue;
      const bare = mask.at(x, z, 0) * 1.15 + mask.at(x, z, 1) * 1.6 + mask.at(x, z, 2); if (bare + hash(a, b, 3) * 0.55 > 0.78 || inHouse(x, z)) continue;
      const big = mask.at(x, z, 3), s = (0.55 + hash(a, b, 4) * 0.65) * smooth(R, R * 0.6, dd) * (Math.hypot(x - world.field.x, z - world.field.z) < 24 ? 0.45 : 0.75 + big * 0.7); if (s < 0.08) continue;
      d.position.set(x, world.height(x, z) - 0.02, z); d.rotation.set(0, hash(a, b, 5) * 6.28, 0); d.scale.set(s * 1.25, s, s * 1.25); d.updateMatrix(); m.setMatrixAt(n, d.matrix); const dry = smooth(0.42, 0.72, big); c.setRGB(0.72 + dry * 0.42, 0.70 + dry * 0.18, 0.6); m.setColorAt(n, c); n++;
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  } };
}

function signs(scene, world) {
  for (const p of world.places) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192; const c = cv.getContext('2d'); c.fillStyle = '#173a24'; c.fillRect(0, 0, 512, 192); c.strokeStyle = '#d9cfa8'; c.lineWidth = 8; c.strokeRect(10, 10, 492, 172); c.fillStyle = '#efe6c4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 92px "Anek Bangla", sans-serif'; c.fillText(p.name, 256, 104);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '90,60,30' : '0,0,0'},.16)`; c.fillRect(Math.random() * 512, Math.random() * 192, 1 + Math.random() * 9, 1 + Math.random() * 3); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.98, 0.06), [0, 0, 0, 0, 1, 1].map(k => new THREE.MeshStandardMaterial(k ? { map: t, roughness: 0.6 } : { color: 0x3a3a34 }))); b.position.y = 2.3; g.add(b);
    for (const q of [-1.1, 1.1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8), new THREE.MeshStandardMaterial({ color: 0x6d6a60, metalness: 0.5, roughness: 0.5 })); l.position.set(q, 1.4, -0.06); g.add(l); }
    const x = p.x * 0.88, z = p.z * 0.88 + 1.5; g.position.set(x, world.height(x, z), z); g.rotation.y = Math.atan2(-p.x || 0.1, -p.z); g.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(g);
  }
}
