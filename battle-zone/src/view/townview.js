// The real town, drawn in squares of 128 m that come and go around the camera. A house is one box; what is on its walls is worked out in the shader.
import * as THREE from 'three'; import { FIELD } from './crops.js'; import { signsOf } from '../sim/villages.js'; import { Shops, bays, codes } from './shops.js';
import { rng, clamp, smooth } from '../sim/rng.js';
import { CHUNK, WATER, FLOOR, USE } from '../sim/town.js';
import { box, cyl, put, merge, tint, softFoliage } from './geo.js';
import { std } from './worldview.js'; import { furnish, boats, oldFronts, kits, FRONT } from './furniture.js'; import { rainTree, mangoTree, palmTree, royalPalm, bananaPlant, bambooClump, bush, farTree, byDistance } from './trees.js';

/** the pictures of the fronts (tools/mymensingh/walls.py), one under the other, as a stack */
export function wallStack(image) {
  const n = image.width, k = image.height / n, c = document.createElement('canvas'); c.width = n; c.height = image.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, n, image.height).data.buffer), n, n, k); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const HASH = 'float hh(vec3 p){ p = fract(p * vec3(.1031, .1130, .1379)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }\nfloat vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(vec3(i, 1.)), hh(vec3(i + vec2(1., 0.), 1.)), f.x), mix(hh(vec3(i + vec2(0., 1.), 1.)), hh(vec3(i + 1., 1.)), f.x), f.y); }\n';
const PARAPET = 0.85;
/** a box without a floor whose walls stand higher than its roof */
function houseGeo() {
  const p = [], n = [], u = [], ix = [], face = (a, nx, ny, nz, f) => { const b = p.length / 3; for (const [x, y, z, s, t] of a) { p.push(x, y, z); n.push(nx, ny, nz); u.push(s, t, f); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  face([[-1, 0, 1, 0, 0], [1, 0, 1, 1, 0], [1, 1, 1, 1, 1], [-1, 1, 1, 0, 1]], 0, 0, 1, 0); face([[1, 0, -1, 0, 0], [-1, 0, -1, 1, 0], [-1, 1, -1, 1, 1], [1, 1, -1, 0, 1]], 0, 0, -1, 1);
  face([[1, 0, 1, 0, 0], [1, 0, -1, 1, 0], [1, 1, -1, 1, 1], [1, 1, 1, 0, 1]], 1, 0, 0, 2); face([[-1, 0, -1, 0, 0], [-1, 0, 1, 1, 0], [-1, 1, 1, 1, 1], [-1, 1, -1, 0, 1]], -1, 0, 0, 3);
  face([[-1, 1, 1, 0, 0], [1, 1, 1, 1, 0], [1, 1, -1, 1, 1], [-1, 1, -1, 0, 1]], 0, 1, 0, 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('face', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(ix); return g;
}
/** `shape`: half width, half length, height, floors; `look`: use, a number of its own, how many people live around, front width */
function houseMat(walls, tex, open = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { wl: { value: walls }, tC: { value: tex.concrete } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 face; attribute vec4 shape, look; varying vec3 vF, vW; flat varying vec4 vS, vK;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position * vec3(shape.x, shape.z, shape.y); if (face.z < 3.5) transformed.y += position.y * ${PARAPET.toFixed(2)} * (1. - step(2.5, look.x) * step(look.x, 3.5)); vF = face; vS = shape; vK = look; vW = (instanceMatrix * vec4(transformed, 1.)).xyz; vF.y = transformed.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#include <lib>\nprecision highp sampler2DArray; uniform sampler2DArray wl; uniform sampler2D tC; varying vec3 vF, vW; flat varying vec4 vS, vK; float glassy = 0.;
      const int FAM[28] = int[28](0, 8, 14, 0, 1, 4, 10, 15, 2, 9, 9, 2, 3, 12, 3, 12, 5, 11, 5, 11, 6, 13, 6, 13, 7, 7, 7, 7);`.replace('#include <lib>', HASH))
      .replace('#include <color_fragment>', `{
        float sd = vK.y, y = vF.y, fc = vF.z; vec3 c; float r7 = hh(vec3(sd * 91., 3., 1.)); int fam = r7 < .34 ? 0 : r7 < .42 ? 1 : r7 < .49 ? 2 : r7 < .56 ? 3 : r7 < .76 ? 4 : r7 < .90 ? 5 : 6;
        if (fc > 3.5 || !gl_FrontFacing) { vec3 k = texture2D(tC, vW.xz / 5.3 + (fc < 3.5 ? vec2(0., vW.y / 5.) : vec2(0.))).rgb; float w = vn(vW.xz * .22 + sd * 40.) * .6 + vn(vW.xz * 1.3) * .4; c = k * mix(vec3(.95, .92, .86), vec3(.50, .49, .44), w); }
        else {
          float len = fc < 1.5 ? vS.x * 2. : vS.y * 2., n = max(1., floor(len / 3.1 + .5)), u = vF.x * n, v = y / ${FLOOR.toFixed(2)}, col = floor(u), fl = floor(v); vec2 q = vec2(fract(u), 1. - fract(v)), gx = vec2(dFdx(vF.x) * n, -dFdx(v)), gy = vec2(dFdy(vF.x) * n, -dFdy(v));
          float r = hh(vec3(col + 1., fc + 2., sd * 173.)), r2 = hh(vec3(col + 5., fc + 9., sd * 311.)), blank = fc < .5 ? .10 : fc < 1.5 ? .3 : .52; int L = 32 + fam; bool narrow = len / n < 1.9;
          if (fl < vS.w - .01) {
            if (r2 > blank && !narrow) L = FAM[fam * 4 + int(r * 3.99)];
            if (fl < .5 && fc < .5) { if (vK.x > .5 && vK.x < 1.5) { int b = int(col), code = b < 10 ? (int(b < 5 ? vK.z : vK.w) >> (4 * (b % 5))) & 15 : 8 + b % 4; L = 16 + code; // the same bays() as in shops.js
                ${open ? 'if (vK.z > 1048575. && code < 8 && q.x > .055 && q.x < .945 && q.y > .235 && q.y < .92) discard;' : ''} } else if (col == floor(n * .5)) L = r < .5 ? 29 : 30; }
          } else { q.y = .62 + fract(v) * .34; gx.y = -gx.y; }
          if (vK.x > 8.5) { L = (vK.x > 9.5 ? 42 : 40) + (fl < .5 ? 1 : 0); }
          c = textureGrad(wl, vec3(q, float(L)), gx, gy).rgb;
          if (L < 16 || (L > 31 && L < 40)) { c = mix(vec3(dot(c, vec3(.35, .45, .2))), c, .55 + .4 * hh(vec3(sd * 19., 8., 2.))); if (fam == 4) c *= vec3(1., .97, .90); }
          if (L >= 32 && L < 40) c *= .9 + .2 * vn(vec2(vF.x * len, y) * .7 + sd * 9.);
          float lum = dot(c, vec3(.33)); if (L < 32 && fl > .5) glassy = smoothstep(.06, .015, lum);
          float band = smoothstep(.06, .0, abs(fract(v + .03) - .03) * ${FLOOR.toFixed(2)} - .05) * step(.5, v); c = mix(c, c * .62, band * .55); // the edge of every floor
          float wet = vn(vec2(vF.x * len * 1.7 + sd * 50., y * .13)) * smoothstep(-2.5, .6, y - vS.z); c = mix(c, c * vec3(.42, .42, .38), smoothstep(.45, .85, wet) * .75); // black rain marks under the roof
          float low = smoothstep(1.1, 0., y + (vn(vec2(vF.x * len * 2., y * 2.) + sd * 7.) - .5) * .9); if (L < 16 || L > 27) c = mix(c, vec3(.20, .165, .125), low * .6); c *= mix(.72, 1., smoothstep(0., .8, y));
          float br = .84 + .30 * hh(vec3(sd * 77., 1., 1.)), wm = hh(vec3(sd * 57., 2., 1.)); c *= mix(vec3(1.), br * vec3(1.02, 1. - .03 * wm, .97 - .12 * wm), L > 15 && L < 29 ? .25 : 1.);
        }
        if (vK.x > 3.5 && vK.x < 8.5 && fc < 3.5 && gl_FrontFacing) { vec3 paint = vK.x < 4.5 ? vec3(1.02, .93, .68) : vK.x < 5.5 ? vec3(.93, 1.0, .92) : vK.x < 6.5 ? vec3(.93, .97, 1.02) : vK.x < 7.5 ? vec3(1.0, .72, .52) : vec3(1.05, .80, .55), foot = vK.x < 4.5 ? vec3(.36, .10, .07) : vK.x < 5.5 ? vec3(.05, .28, .15) : vK.x < 6.5 ? vec3(.10, .22, .38) : vec3(.38, .09, .06);
          float g = dot(c, vec3(.33)), dark = smoothstep(.10, .22, g); vec3 q = paint * (.34 + .55 * g) * (.86 + .2 * vn(vec2(vF.x * 9., y))); c = mix(c, q, dark * .85); if (y < .95 && dark > .1) c = mix(foot * (.7 + .8 * g), c, smoothstep(.90, .95, y)); }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .16, glassy);');
  }; m.customProgramCacheKey = () => 'house' + open; return m;
}
/** a small house of corrugated iron: walls, a gable roof with eaves and a door */
function tinGeo() {
  const E = 1.0, p = [], n = [], f = [], tri = (a, b, c, k) => { const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), v = new THREE.Vector3(...c).sub(new THREE.Vector3(...a)), m = u.cross(v).normalize(); for (const q of [a, b, c]) { p.push(...q); n.push(m.x, m.y, m.z); f.push(k); } }, quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  quad([-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1], 0); quad([1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1], 1); quad([1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1], 2); quad([-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1], 2); tri([1, 1, 1], [1, 1, -1], [1, 2, 0], 2); tri([-1, 1, -1], [-1, 1, 1], [-1, 2, 0], 2);
  quad([-1, 1, 1], [1, 1, 1], [1, 2, 0], [-1, 2, 0], 3); quad([1, 1, -1], [-1, 1, -1], [-1, 2, 0], [1, 2, 0], 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(f, 1)); return g;
}
function tinMat(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tT: { value: tex.tin } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec4 shape, look; varying vec3 vL; varying float vP; flat varying vec4 vS, vK;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (part > 2.5) objectNormal = normalize(vec3(0., shape.y, sign(normal.z) * 1.1));')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * shape.x, min(position.y, 1.) * 2.5 + max(position.y - 1., 0.) * min(1.5, shape.y * .55), position.z * shape.y); if (part > 2.5) { transformed.x += position.x * .3; transformed.z += position.z * .45; transformed.y += position.y < 1.5 ? -.18 : .06; } vL = transformed; vP = part; vS = shape; vK = look;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tT; varying vec3 vL; varying float vP; flat varying vec4 vS, vK;\n' + HASH).replace('#include <color_fragment>', `{
      vec2 u = vP > 2.5 || vP < 1.5 ? vec2(vL.x, vP > 2.5 ? vL.z : vL.y) : vec2(vL.z, vL.y); vec3 c = texture2D(tT, u / 2.4 + vK.y * 7.).rgb; float r = hh(vec3(vK.y * 61., 2., 5.)), g = dot(c, vec3(.33)), age = vn(u * .6 + vK.y * 30.) * .6 + vn(u * 3.) * .4;
      if (vP > 2.5) { c = mix(vec3(g) * vec3(1.25, 1.22, 1.15), c * vec3(1.25, .80, .58), clamp(r * 1.5 - .2 + (age - .5) * 1.4, 0., 1.)); }
      else { vec3 t = r < .35 ? vec3(.95, 1.02, 1.0) : r < .55 ? vec3(.62, .92, .86) : r < .7 ? vec3(.68, .82, 1.05) : vec3(1.15, .92, .70); c = mix(vec3(g), c, .35) * t * (.75 + .5 * age); c = mix(c, vec3(.2, .15, .1), smoothstep(.8, .0, vL.y + (age - .5)) * .7);
        if (vP < .5) { float d = abs(vL.x) - .48, w = max(abs(abs(vL.x) - 1.45) - .34, abs(vL.y - 1.45) - .42); if (d < 0. && vL.y < 2.02) c = vec3(.20, .105, .06) * (.7 + .5 * vn(vec2(vL.x * 14., vL.y * 1.3))) * (abs(vL.x) < .02 ? .3 : 1.); else if (w < 0. && vS.x > 2.1) c = vec3(.17, .10, .06) * (abs(fract(vL.x * 8.) - .5) < .1 ? .3 : 1.); } }
      if (!gl_FrontFacing) c *= .35; diffuseColor.rgb = c; }`);
  }; m.customProgramCacheKey = () => 'tinhouse'; return m;
}

/** grass, bare earth, rice fields and mud; `soil`: how built-up it is, what grows there (0 land, 1 lawn, 2 yard, 3 playing field) */
function groundMat(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex.lawn, normalMap: tex.n_ground, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tD: { value: tex.dirt }, tS: { value: tex.sand } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 soil; varying vec3 vO; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vO = soil;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vP; uniform sampler2D tD, tS;\n' + HASH + FIELD).replace('#include <map_fragment>', `
      vec2 q = vP.xz; float big = vn(q / 41.) * .6 + vn(q / 13.) * .4, fine = vn(q / 2.3);
      vec3 g1 = texture2D(map, q / 3.1).rgb, g2 = texture2D(map, q.yx / 13.7).rgb, gr = g1 * mix(vec3(1.), g2 / vec3(.064, .221, .017), .45) * vec3(2.05, 1.06, 1.9); gr = mix(gr, gr * vec3(1.7, 1.08, 1.1), smoothstep(.5, .8, big) * .5);
      vec3 di = texture2D(tD, q / 3.7).rgb * (.75 + .6 * texture2D(tD, q.yx / 17.).g * 3.), sa = texture2D(tS, q / 4.3).rgb * .9; di = mix(di, vec3(dot(di, vec3(.4))) * vec3(1.35, 1.15, .92), .55) * 1.25;
      { float ur = smoothstep(.35, .8, vO.x); vec3 cg = texture2D(tS, q / 1.9).rgb * vec3(.50, .475, .43) * (.7 + .5 * fine); di = mix(di, cg, ur * .75); }
      float bare = smoothstep(.58, .98, vO.x + (big - .5) * .8 + (fine - .5) * .35); vec3 col = gr; float river = step(5., vO.z), reg = vO.z - 10. * river;
      if (vO.x < .2 && vO.y < .5 && reg < .16) { float an = .35 + .25 * sin(floor(q.x / 400.) * 3.); vec2 uv = vec2(q.x * cos(an) + q.y * sin(an), q.y * cos(an) - q.x * sin(an)) / vec2(31., 19.); uv.x += mod(floor(uv.y), 2.) * .4; vec2 id = floor(uv), f = fract(uv); float r = fieldNo(id), rim = min(min(f.x, 1. - f.x) * 31., min(f.y, 1. - f.y) * 19.);
        vec3 rice = r < .4 ? vec3(.085, .16, .03) : r < .62 ? vec3(.15, .20, .045) : r < .8 ? vec3(.26, .23, .075) : vec3(.12, .10, .06); rice *= .75 + g1.g * 1.1 + .10 * sin(f.y * 19. * 9.); col = mix(col, mix(gr * .9, rice, smoothstep(.3, .8, rim + fine - .5)), smoothstep(.2, .08, vO.x) * smoothstep(.16, .10, reg)); }
      if (vO.y > 2.5) bare = smoothstep(.5, .75, big) * .7; else if (vO.y > 1.5) bare = mix(bare, .55, .4); else if (vO.y > .5) bare *= .15;
      col = mix(col, di, bare); col = mix(col, mix(sa * vec3(.8, .75, .66), gr, river * smoothstep(-1.1, -.5, vP.y)), smoothstep(-.15, -.6, vP.y));
      if (river > .5 && reg > .07 && vP.y > -1.3 && vP.y < -.02) { vec2 u = q / .62; u.x += mod(floor(u.y), 2.) * .5; vec2 f = min(fract(u), 1. - fract(u)); float gap = smoothstep(.13, .05, min(f.x, f.y) + (fine - .5) * .06); vec3 cc = vec3(.30, .30, .275) * (.65 + .5 * vn(floor(u) * 7.3) + .25 * (fine - .5)); cc = mix(cc, gr * 1.1, clamp(gap + smoothstep(.55, .75, big * .6 + fine * .4), 0., 1.)); col = mix(col, cc, smoothstep(-.02, -.12, vP.y)); } // blocks of concrete hold the bank of a town col *= mix(1., .45, smoothstep(${(WATER + 0.15).toFixed(2)}, ${(WATER - 0.05).toFixed(2)}, vP.y));
      diffuseColor.rgb = col;`);
  }; m.customProgramCacheKey = () => 'townground'; return m;
}
/** all streets: `lane`: metres from the middle, half width, metres along, kind (0 asphalt, 1 concrete, 2 earth, 3 rails) */
function roadMat(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tC: { value: tex.concrete }, tD: { value: tex.dirt }, tA: { value: tex.asphalt }, tS: { value: tex.sand }, tR: { value: tex.rock }, tP: { value: tex.planks } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lane; varying vec4 vL; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vL = lane;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vL; varying vec3 vP; uniform sampler2D tC, tD, tR, tP, tS, tA; float shine = 0.;\n' + HASH).replace('#include <color_fragment>', `{
      vec2 q = vP.xz; float d = abs(vL.x), hw = vL.y, k = vL.w, ed = d - hw; vec3 cc = texture2D(tC, q / 3.3).rgb, c2 = texture2D(tC, q.yx / 19.).rgb, di = texture2D(tD, q / 3.7).rgb; float g = dot(cc, vec3(.33)) / .30, n1 = vn(q * .35), n2 = vn(q * 1.7), n3 = vn(q * 7.), wob = (n2 - .5) * .5 + (n3 - .5) * .25; vec3 c; float a;
      di = mix(di, vec3(dot(di, vec3(.4))) * vec3(1.35, 1.15, .92), .55) * 1.5; if (k < 1.5) di = mix(di, texture2D(tS, q / 1.9).rgb * vec3(.50, .475, .43) * (.7 + .5 * n2), .7);
      if (k < .5) { vec3 as = mix(vec3(.225), texture2D(tA, q / 2.6).rgb, .36), a2 = texture2D(tA, q.yx / 11.3).rgb; c = as * mix(1., a2.g / .23, .3) * mix(.62, .82, n1); float t = smoothstep(.55, .0, abs(abs(d - hw * .5) - .8)); c *= 1. - .16 * t; // wheel tracks
        float patchy = step(.80, vn(floor(q / vec2(2.7, 1.9)) * 1.7)) * step(.3, n1); c = mix(c, c * .62, patchy * .7); float crack = smoothstep(.02, .0, abs(vn(q * 1.3 + n3 * .6) - .5)) * smoothstep(.45, .7, vn(q * .13)); c *= 1. - crack * .22;
        if (hw > 3.9) { float wear = smoothstep(.25, .6, n2 * .6 + n1 * .5); if (d < .07 && fract(vL.z / 9.) < .42) c = mix(c, vec3(.80, .79, .75), .85 * wear); if (abs(d - hw + .35) < .06) c = mix(c, vec3(.80, .79, .75), .8 * wear); }
        c = mix(c, di * .9, smoothstep(-1.5, .1, ed + wob) * .65); shine = .12 * n1; }
      else if (k < 1.5) { c = vec3(.25, .24, .215) * (.6 + .45 * g) * (.8 + .35 * n1); float j = min(abs(fract(vL.z / 3.6) - .5) * 3.6, 9.); c *= 1. - .45 * smoothstep(.03, .0, abs(j - 1.8)); c = mix(c, vec3(.11, .105, .09), smoothstep(.55, .85, n2 * .5 + n1 * .5) * .45); c = mix(c, di * .8, smoothstep(-.6, .1, ed + wob * .6) * .7); }
      else if (k < 2.5) { c = di * (.8 + .4 * n1); c = mix(c, c * vec3(.62, .70, .42), smoothstep(.35, .0, d + wob) * .5 * step(1., hw)); }
      else { float z = vL.z / .62, f = abs(fract(z) - .5); c = texture2D(tR, q / 1.1).rgb * .75 * (.7 + .6 * n3); c = mix(c, vec3(.17, .13, .095) * (.7 + .5 * n3), .5); if (f < .19 && d < 1.25) c = texture2D(tP, vec2(vL.x, z) * .5).rgb * vec3(.55, .5, .46); }
      a = smoothstep(.16, -.10, ed + wob * (k < 1.5 ? .5 : 1.6)); float dust = smoothstep(1.35, .1, ed + (n1 - .5) * 1.2 + wob) * (k < 1.5 ? .85 : 0.); vec3 out3 = mix(di * (.75 + .3 * n1), c, a); diffuseColor = vec4(out3, max(a, dust)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - shine;');
  }; m.customProgramCacheKey = () => 'townroad'; return m;
}
/** the white gable over the door of an old college */
function gable() { const W = 5.2, H = 2.3, f = new THREE.Shape([[-W, 0], [W, 0], [W, 0.7], [0, H], [-W, 0.7]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(f, { depth: 0.5, bevelEnabled: false }).translate(0, 0, -0.35), rim = [-1, 1].map(e => put(box(5.7, 0.2, 0.74, 1, 0xf4f1e8), e * W / 2, (H + 0.7) / 2 + 0.12, -0.08, 0, 0, -e * Math.atan2(H - 0.7, W))); return merge([tint(g, 0xe6e2d6), ...rim]); }
const SURFACE = { trunk: 0, primary: 0, secondary: 0, tertiary: 0, unclassified: 0, residential: 1, living_street: 1, service: 1, pedestrian: 1, footway: 1, steps: 1, track: 2, path: 2, rail: 3 }, RANK = ['path', 'track', 'footway', 'steps', 'service', 'pedestrian', 'living_street', 'residential', 'unclassified', 'rail', 'tertiary', 'secondary', 'primary', 'trunk'];

/** the points of a line with the direction to its right, and extra points where it is long or climbs */
function spine(l, deck, z0) {
  const o = [], p = l.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (l.rise ? 6 : 40))); for (let k = i ? 1 : 0; k <= n; k++) o.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, l.at[i / 2] + (L * k) / n]); }
  return o.map(([x, z, s], i) => { const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], c = o[i]; let ux = c[0] - a[0], uz = c[1] - a[1], vx = b[0] - c[0], vz = b[1] - c[1]; const m = Math.hypot(ux, uz) || 1, n = Math.hypot(vx, vz) || 1; if (i === 0) { ux = vx / n; uz = vz / n; } else { ux /= m; uz /= m; } if (i === o.length - 1) { vx = ux; vz = uz; } else { vx /= n; vz /= n; } let tx = ux + vx, tz = uz + vz; const t = Math.hypot(tx, tz) || 1; tx /= t; tz /= t; const k = 1 / Math.max(0.5, tx * ux + tz * uz); return { x, z, s, y: deck(l, s) + z0, rx: -tz * k, rz: tx * k }; });
}
/** a long box along a street: `off` metres to the right, half width `hw`, from y0 to y1 over it */
function beam(sp, off, hw, y0, y1) {
  const p = [], ix = [], n = []; sp.forEach((q, i) => { const c = [[off - hw, y0], [off + hw, y0], [off + hw, y1], [off - hw, y1]]; for (let k = 0; k < 4; k++) for (const [a, b] of [c[k], c[(k + 1) % 4]]) { p.push(q.x + q.rx * a, q.y + b, q.z + q.rz * a); const m = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]; n.push(q.rx * m[0], m[1], q.rz * m[0]); } if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 8 + k * 2, b = i * 8 + k * 2; ix.push(a, a + 1, b, a + 1, b + 1, b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap((_, k) => (k % 3 ? [] : [(p[k] + p[k + 1]) / 2.6, (p[k + 2] + p[k + 1]) / 2.6])), 2)); g.setIndex(ix); return tint(g);
}

const SIGNS = ['মুদি দোকান', 'চা ঘর', 'ঔষধালয়', 'বস্ত্র বিতান', 'হার্ডওয়্যার', 'ফলের দোকান', 'মোবাইল সার্ভিস', 'মিষ্টান্ন ভান্ডার', 'লাইব্রেরি', 'টেইলার্স', 'কম্পিউটার ও ফটোকপি', 'বেকারি', 'সেলুন', 'ইলেকট্রিক', 'জুয়েলার্স', 'রেস্তোরাঁ', 'ডেন্টাল কেয়ার', 'স্টুডিও', 'জুতার দোকান', 'ফার্নিচার', 'বই ঘর', 'ডিপার্টমেন্টাল স্টোর', 'কসমেটিকস', 'হোটেল ও রেস্টুরেন্ট'];
const OWN = ['ব্রহ্মপুত্র', 'ভাই ভাই', 'মায়ের দোয়া', 'রূপসী', 'সোনার বাংলা', 'বিসমিল্লাহ', 'শাপলা', 'পদ্মা', 'নিউ', 'জনতা', 'মেঘনা', 'গ্রামবাংলা', 'আল-আমিন', 'বন্ধু', 'সবুজ', 'তিতাস', 'একতা', 'স্বপ্ন', 'রংধনু', 'মাতৃছায়া', 'প্রভাতি', 'সুরমা', 'দোয়েল', 'নকশী'];
/** what is written on the shops of shops.js: four boards for each kind, then 16 for the ones that are shut */
const TRADE = [['স্টোর', 'জেনারেল স্টোর', 'ভ্যারাইটিজ স্টোর', 'মুদি ঘর'], ['টি স্টল', 'চা ঘর', 'টি স্টল', 'চায়ের দোকান'], ['ফার্মেসি', 'মেডিকেল হল', 'ড্রাগ হাউস', 'ফার্মেসি'], ['বস্ত্রালয়', 'ফেব্রিক্স', 'শাড়ি ঘর', 'গার্মেন্টস'], ['হার্ডওয়্যার', 'স্যানিটারি', 'হার্ডওয়্যার', 'পেইন্টস'], ['ফল ভান্ডার', 'ফলের দোকান', 'ফল ভান্ডার', 'ফ্রুটস'], ['টেলিকম', 'মোবাইল সেন্টার', 'টেলিকম', 'মোবাইল পয়েন্ট'], ['মিষ্টান্ন ভান্ডার', 'সুইটস', 'দধি ঘর', 'মিষ্টি ঘর']];
/** made-up shop names, painted on one picture: 4 x 12 boards */
/** what stands on the billboards: good wishes, nothing to buy */
const ADS = [['ময়মনসিংহে স্বাগতম', 'শিক্ষা ও সংস্কৃতির নগরী', '#0b6b43', '#07452c', '#ffe27a'], ['গাছ লাগান', 'পরিবেশ বাঁচান', '#5da035', '#1f5f2c', '#ffffff'], ['সাবধানে গাড়ি চালান', 'একটি দুর্ঘটনা সারা জীবনের কান্না', '#f1c21b', '#e09a10', '#1a1712'], ['ব্রহ্মপুত্র নদ বাঁচান', 'নদীতে ময়লা ফেলবেন না', '#1f7fb8', '#0d3f73', '#ffffff']];
const ads = () => ADS.map(([big, small, a, b, ink], n) => {
  const W = 1024, H = 522, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), r = rng(n + 3), g = x.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalAlpha = 0.16; x.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(W * (0.1 + i * 0.22), H * 1.05, 190, 90 + r() * 90, 0, 0, 7); x.fill(); } x.globalAlpha = 1; x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const [s, y, size] of [[big, 205, 138], [small, 365, 62]]) { let p = size; do x.font = `800 ${p}px "Anek Bangla", sans-serif`; while (x.measureText(s).width > W - 110 && (p -= 3) > 20); x.fillText(s, W / 2, y); }
  for (let i = 0; i < 240; i++) { x.fillStyle = `rgba(50,42,30,${0.02 + r() * 0.07})`; x.fillRect(r() * W, r() * H, 1 + r() * 3, 8 + r() * 60); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
});
function boards() {
  const W = 512, H = 96, c = document.createElement('canvas'); c.width = W * 4; c.height = H * 12; const x = c.getContext('2d'), r = rng(5), C = [['#0d5c2e', '#fff'], ['#b3151b', '#ffe94a'], ['#143f8f', '#fff'], ['#f3efe2', '#b3151b'], ['#f2c21a', '#8c1010'], ['#f3efe2', '#0d5c2e'], ['#101a3a', '#ffd84a'], ['#e8e4da', '#143f8f'], ['#7a1147', '#fff']];
  for (let i = 0; i < 48; i++) { const [bg, fg] = C[Math.floor(r() * C.length)], X = (i % 4) * W, Y = Math.floor(i / 4) * H, t = `${OWN[(i * 7) % 24]} ${i < 32 ? TRADE[i >> 2][i & 3] : SIGNS[(i * 5 + 3) % 24]}`; x.fillStyle = bg; x.fillRect(X, Y, W, H); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X, Y + H - 14, W, 14); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let p = 62; do x.font = `800 ${p}px "Anek Bangla", sans-serif`; while (x.measureText(t).width > W - 46 && (p -= 3) > 20); x.fillText(t, X + W / 2, Y + H / 2 + 2); for (let k = 0; k < 160; k++) { x.fillStyle = `rgba(${r() < 0.6 ? '70,55,35' : '0,0,0'},${0.05 + r() * 0.12})`; x.fillRect(X + r() * W, Y + r() * H, 1 + r() * 7, 1 + r() * 14); } x.strokeStyle = 'rgba(40,35,30,.8)'; x.lineWidth = 5; x.strokeRect(X + 2, Y + 2, W - 4, H - 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const DUMMY = new THREE.Object3D(), WHITE = new THREE.Color(1, 1, 1);
export class TownView {
  constructor(scene, town, tex, walls, { near = 1, far = 6, sharp = 8, trees = [54, 140] } = {}) {
    Object.assign(this, { scene, town, tex, near, far, reach: trees, wasAt: { x: 1e9, z: 0 }, origin: { x: 0, z: 0 }, ox: 0, oz: 0, chunks: new Map(), queue: [], time: { value: 0 } }); this.root = new THREE.Group(); scene.add(this.root);
    this.geo = { house: houseGeo(), tin: tinGeo(), tank: merge([cyl(0.62, 0.62, 1.15, 14, 0x17181a), put(cyl(0.3, 0.62, 0.28, 14, 0x17181a), 0, 0.71, 0), ...[-0.35, 0, 0.35].map(y => put(cyl(0.65, 0.65, 0.07, 14, 0x232427), 0, y, 0)), put(cyl(0.24, 0.24, 0.1, 10, 0x0f1012), 0, 0.88, 0)]), rod: merge([[-0.09, -0.09], [0.09, -0.09], [0.09, 0.09], [-0.09, 0.09]].map(([x, z]) => put(cyl(0.012, 0.012, 1.1, 4, 0x4a2b1a), x, 0.95, z)).concat(put(box(0.3, 0.55, 0.3, 1, 0xa09a8c), 0, 0.27, 0))), slab: box(1, 1, 1, 1), board: new THREE.PlaneGeometry(1, 1),
      dome: merge([put(cyl(1.02, 1.05, 0.35, 28, 0xe9ecdf), 0, 0.17, 0), tint(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.35, 0), 0x2f7a55), put(cyl(0.03, 0.05, 0.5, 8, 0xd9b34a), 0, 1.55, 0), tint(new THREE.SphereGeometry(0.09, 10, 8).translate(0, 1.5, 0), 0xd9b34a)]),
      minaret: merge([put(cyl(0.42, 0.5, 4, 10, 0xe4e8da), 0, 2, 0), ...[1.4, 2.8, 3.95].map(y => put(cyl(0.6, 0.6, 0.07, 10, 0x2f7a55), 0, y, 0)), tint(new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1).translate(0, 4, 0), 0x2f7a55)]),
      spire: merge([put(cyl(0.72, 1, 0.6, 8, 0xd98b4a), 0, 0.3, 0), put(cyl(0.45, 0.74, 0.8, 8, 0xe6d9bd), 0, 1, 0), put(cyl(0.12, 0.46, 0.9, 8, 0xd98b4a), 0, 1.85, 0), put(cyl(0.015, 0.02, 0.8, 5, 0x8a6a2a), 0, 2.7, 0)]),
      flag: merge([put(cyl(0.035, 0.05, 6.4, 8, 0xd8d8d2), 0, 3.2, 0), put(cyl(0.4, 0.5, 0.3, 10, 0xb0a89a), 0, 0.15, 0), put(box(1.5, 0.9, 0.02, 1, 0x006a4e), 0.78, 5.8, 0), put(cyl(0.3, 0.3, 0.026, 20, 0xf42a41).rotateX(Math.PI / 2), 0.7, 5.8, 0)]), pole: merge([put(cyl(0.11, 0.17, 8.6, 8, 0x9d978a), 0, 4.3, 0), put(box(1.7, 0.09, 0.09, 1, 0x59544b), 0, 7.9, 0), put(box(1.2, 0.08, 0.08, 1, 0x59544b), 0, 7.2, 0), ...[-0.75, 0.75, 0].map(x => put(cyl(0.05, 0.07, 0.2, 6, 0x6b3a24), x, 8.05, 0))]) };
    const card = (map, color, sway) => { const m = softFoliage(std({ map, alphaTest: 0.42, side: THREE.DoubleSide, color, roughness: 0.75 }), sway); m.userData.time.value = 0; return m; }, mango = card(tex.mango, 0xffffff, '.012 * max(position.y - 3., 0.)'), rain = card(tex.rain, 0xb2cfae, '.010 * max(position.y - 4., 0.)'), palm = card(tex.fronds, 0xffffff, '.03 * max(position.y - 4.5, 0.)'), wide = card(tex.fronds, 0xffffff, '.03 * max(position.y - 1.2, 0.)'), cane = card(tex.bamboo, 0xe6ecc4, '.02 * position.y'); this.leaves = [mango, rain, palm, wide, cane];
    this.mat = { house: houseMat(walls, tex), open: houseMat(walls, tex, true), tin: tinMat(tex), ground: groundMat(tex), road: roadMat(tex), stone: std({ map: tex.concrete, normalMap: tex.n_wall }), plain: std({ roughness: 0.55 }), rail: std({ color: 0x6d6259, metalness: 0.75, roughness: 0.4 }), sign: new THREE.MeshStandardMaterial({ map: boards(), roughness: 0.55 }), wire: new THREE.LineBasicMaterial({ color: 0x14130f, transparent: true, opacity: 0.8 }), bark: std({ map: tex.bark, normalMap: tex.n_bark }), cane: std({ color: 0x9aa35a, roughness: 0.6 }), pale: std({ map: tex.concrete, normalMap: tex.n_wall, color: 0xffffff }) };
    this.mat.sign.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float which;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vec2(mod(which, 4.), 11. - floor(which / 4.)) + uv) / vec2(4., 12.);'); };
    const B = this.mat.bark, pale = this.mat.pale; this.trees = [[...rainTree(1), farTree('rain', tex.rain), B, rain], [...mangoTree(1), farTree('mango', tex.mango), B, mango], [...palmTree(), farTree('palm', tex.fronds), pale, palm], [...bambooClump(), farTree('bamboo', tex.bamboo), this.mat.cane, cane], [...rainTree(2), farTree('rain', tex.rain), B, rain], [...royalPalm(), farTree('royal', tex.fronds), pale, palm], [...bananaPlant(), farTree('banana', tex.fronds), pale, wide]]; // in the order of TREES
    this.lite = [rainTree(1, true), mangoTree(1, true), palmTree(true), bambooClump(true), rainTree(2, true), royalPalm(true), bananaPlant(true)]; // the same some way off
    this.fronts = oldFronts(town); Object.assign(this.geo, { street: kits(), gable: gable() }); this.mat.bush = card(tex.plants, 0xffffff, '.03 * max(position.y, 0.)'); this.leaves.push(this.mat.bush); this.mat.strip = std({ map: tex.lawn, color: 0xd8b0d0 }); this.mat.boat = std({ map: tex.planks, side: THREE.DoubleSide, roughness: 0.7 });
    this.water = this.makeWater(); this.sorted = town.lines.slice().sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind)); this.rank = new Map(this.sorted.map((l, i) => [l.id, i]));
  }
  makeWater() {
    const n = this.tex.n_rough.clone(); n.needsUpdate = true; const m = new THREE.MeshStandardMaterial({ color: 0x3b4636, roughness: 0.07, normalMap: n, transparent: true, opacity: 0.93, envMapIntensity: 1.5 }); m.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float time;').replace('#include <map_fragment>', '').replace('#include <normal_fragment_maps>', 'vec3 w1 = texture2D(normalMap, vW.xz * .055 + time * vec2(.012, .009)).xyz * 2. - 1., w2 = texture2D(normalMap, vW.zx * .13 - time * vec2(.017, .011)).xyz * 2. - 1.; vec3 wn = normalize(vec3((w1.xy + w2.xy) * .11, 1.)); normal = normalize((viewMatrix * vec4(wn.x, wn.z, wn.y, 0.)).xyz);'); };
    const w = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK, CHUNK).rotateX(-Math.PI / 2), m); w.receiveShadow = true; return w;
  }
  instances(group, geo, mat, list, set, { shadow = true, extra } = {}) {
    if (!list.length) return null; const g = extra ? geo.clone() : geo, m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((o, i) => { DUMMY.position.set(0, 0, 0); DUMMY.rotation.set(0, 0, 0); DUMMY.scale.setScalar(1); set(DUMMY, o); DUMMY.position.x -= this.ox; DUMMY.position.z -= this.oz; DUMMY.updateMatrix(); m.setMatrixAt(i, DUMMY.matrix); });
    if (extra) for (const k in extra) { const a = list.map(extra[k]), w = Array.isArray(a[0]) ? a[0].length : 1; g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a.flat()), w)); m.userData.own = true; } m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m;
  }
  /** numbers of 40 km are too coarse for a graphics chip: 32 x 32 squares share a middle of their own */
  middle(i, j) { const t = this.town, B = CHUNK * 32; this.ox = t.X0 + (Math.floor(i / 32) + 0.5) * B; this.oz = t.Z0 + (Math.floor(j / 32) + 0.5) * B; }
  /** the point of the district that lies at 0, 0 of the scene */
  setShops(kit) { this.shops = new Shops(this.root, kit); }
  setOrigin(x, z) { this.origin = { x, z }; this.root.position.set(-x, 0, -z); }
  /** what is seen from everywhere: ground, streets, houses, trees far away */
  build(i, j) {
    this.middle(i, j); const { ox, oz } = this, t = this.town, x0 = t.X0 + i * CHUNK, z0 = t.Z0 + j * CHUNK, g = new THREE.Group(), c = { i, j, x0, z0, g, detail: null }; this.root.add(g); g.position.set(ox, 0, oz);
    { // ground
      const bed = t.bed(i, j), n = bed ? 32 : 8, cell = CHUNK / n, p = [], nor = [], soil = [], ix = [], lands = t.landsIn(i, j), river = !!bed && t.waters.some(w => w.k === 'river' && w.x0 < x0 + CHUNK && w.x1 > x0 && w.z0 < z0 + CHUNK && w.z1 > z0), v = new THREE.Vector3(), Y = (a, b) => (bed ? bed[clamp(b, 0, n) * (n + 1) + clamp(a, 0, n)] : 0);
      for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const x = x0 + a * cell, z = z0 + b * cell; p.push(x - ox, Y(a, b), z - oz); v.set(Y(a - 1, b) - Y(a + 1, b), 2 * cell, Y(a, b - 1) - Y(a, b + 1)).normalize(); nor.push(v.x, v.y, v.z); let k = 0; for (const l of lands) if (x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1 && t.has(l.p, x, z)) k = Math.max(k, { green: 1, yard: 2, pitch: 3, forest: 0 }[l.k]); soil.push(t.crowd(x, z), k, t.region(x, z) + (river && Y(a, b) < -0.02 ? 10 : 0)); }
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const q = b * (n + 1) + a; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap((_, k) => (k % 3 ? [] : [p[k] / 3, p[k + 2] / 3])), 2)); geo.setAttribute('soil', new THREE.Float32BufferAttribute(soil, 3)); geo.setIndex(ix); const m = new THREE.Mesh(geo, this.mat.ground); m.receiveShadow = true; m.userData.own = true; g.add(m);
      if (bed) { const w = new THREE.Mesh(this.water.geometry, this.water.material); w.position.set(x0 + CHUNK / 2 - ox, WATER, z0 + CHUNK / 2 - oz); w.receiveShadow = true; w.renderOrder = 1; g.add(w); }
    }
    this.streets(c, x0, z0);
    const [a, b] = t.housesIn(i, j), solid = [], tin = [], list = (c.houses = []); for (let k = a; k < b; k++) { const h = t.house(k); list.push(h); (h.kind === 2 ? tin : solid).push(h); }
    for (const h of solid) { const r = rng(1 + Math.floor(h.seed * 1e6)); if (h.floors > 1 && Math.min(h.hx, h.hz) > 3 && r() < 0.75) { const q = r() < 0.5 ? -1 : 1, e = r() < 0.5 ? -1 : 1, lx = q * (h.hx - 1.6), lz = e * (h.hz - 1.9); h.stair = [lx, lz]; } } // the little house over the stairs
    const world = (h, lx, lz) => [h.x + lx * Math.cos(h.rot) + lz * Math.sin(h.rot), h.z - lx * Math.sin(h.rot) + lz * Math.cos(h.rot)], all = [...solid, ...solid.filter(h => h.stair).map(h => { const [x, z] = world(h, ...h.stair); return { x, z, rot: h.rot, hx: 1.35, hz: 1.65, y: h.floors * FLOOR, floors: 0, tall: 2.3, kind: 0, seed: h.seed, top: true }; })];
    const place = (d, h) => { d.position.set(h.x, h.y || 0, h.z); d.rotation.y = h.rot; }; c.walls = this.instances(g, this.geo.house, this.mat.house, all, place, { extra: { shape: h => [h.hx, h.hz, h.tall || h.floors * FLOOR, h.floors], look: h => [h.top ? 3 : this.fronts.get(h.id) ?? h.kind, h.seed, ...(h.kind === 1 ? codes(bays(h), false) : [0, 0])] } }); c.solid = all; this.instances(g, this.geo.tin, this.mat.tin, tin, place, { extra: { shape: h => [h.hx, h.hz, 2.5, 1], look: h => [2, h.seed, 0, 0] } }); c.world = world;
    this.instances(g, this.geo.street.boat, this.mat.boat, boats(t, i, j), (d, o) => { d.position.set(o.x, WATER + 0.02, o.z); d.rotation.set(0, o.turn, 0.02); d.scale.setScalar(o.size); });
    this.landmarks(c, solid.filter(h => h.kind > USE.hall));
    const wood = (c.trees = t.treesIn(i, j));
    c.woods = []; for (let k = 0; k < this.trees.length; k++) this.wood(c, g, k, wood.filter(o => o.kind === k));
    return c;
  }
  /** what makes a school, a mosque or a temple known from afar */
  landmarks(c, list) {
    const at = (d, h) => { const [x, z] = c.world(h, h.lx || 0, h.lz || 0); d.position.set(x, h.up || 0, z); d.rotation.y = h.rot; d.scale.set(...(h.s || [1, 1, 1])); }, of = k => list.filter(h => h.kind === k), top = h => h.floors * FLOOR + PARAPET;
    const M = of(USE.mosque), R = h => Math.min(h.hx, h.hz) * 0.62; this.instances(c.g, this.geo.dome, this.mat.plain, M.map(h => ({ ...h, lz: 0, up: top(h) - 0.5, s: [R(h), R(h), R(h)] })), at); this.instances(c.g, this.geo.minaret, this.mat.plain, M.map(h => ({ ...h, lx: -h.hx + 0.6, lz: h.hz - 0.6, s: [1, top(h) / 4 + 1.6, 1] })), at);
    this.instances(c.g, this.geo.spire, this.mat.plain, of(USE.temple).map(h => ({ ...h, up: top(h) - 0.4, s: [Math.min(h.hx, h.hz) * 0.7, Math.min(h.hx, h.hz) * 0.9, Math.min(h.hx, h.hz) * 0.7] })), at);
    this.instances(c.g, this.geo.flag, this.mat.plain, of(USE.school).map(h => ({ ...h, lx: h.hx * 0.35, lz: h.hz + 7 })).filter(h => { const [x, z] = c.world(h, h.lx, h.lz), q = this.town.roadAt(x, z); return this.town.wall(x, z, 2) > 1 && this.town.ground(x, z) > -0.05 && !(q && q.d < q.line.w / 2 + 0.6); }), at);
  }
  /** a board with the real name of a place */
  board(text, kind) {
    const W = 1024, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), [bg, fg] = { 4: ['#f4efe0', '#7a1210'], 5: ['#0c5a34', '#fff7d8'], 6: ['#f2f6fa', '#b3151b'], 7: ['#f2c21a', '#14110c'], 8: ['#a3201a', '#ffe08a'] }[kind]; x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(8, 8, W - 16, H - 16); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let p = 74; do x.font = `800 ${p}px "Anek Bangla", sans-serif`; while (x.measureText(text).width > W - 70 && (p -= 3) > 18); x.fillText(text, W / 2, H / 2 + 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  }
  /** the name of a village on a green board of sheet metal, as at the roads of the country */
  village(p, up) {
    const W = 512, H = 224, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#14603a'; x.fillRect(0, 0, W, H); x.strokeStyle = '#f2f1e6'; x.lineWidth = 7; x.strokeRect(12, 12, W - 24, H - 24); x.fillStyle = '#f6f5ea'; x.textAlign = 'center'; x.textBaseline = 'middle'; const line = (s, y, size) => { do x.font = `800 ${size}px "Anek Bangla", sans-serif`; while (x.measureText(s).width > W - 60 && (size -= 3) > 18); x.fillText(s, W / 2, y); }; line(p.bn, up ? 92 : 116, 88); if (up) line(up, 174, 40);
    const r = rng(p.x * 7 + p.z); for (let i = 0; i < 260; i++) { const e = r() < 0.6; x.fillStyle = `rgba(${r() < 0.5 ? '96,62,34' : '30,34,26'},${0.05 + r() * 0.16})`; x.fillRect(e ? (r() < 0.5 ? r() * 26 : W - r() * 26) : r() * W, r() * H, 1 + r() * 9, 1 + r() * 14); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
  }
  streets(c, x0, z0) {
    const t = this.town, p = [], nor = [], lane = [], ix = [], stone = [], steel = [], ls = [...t.linesIn(c.i, c.j)].sort((a, b) => this.rank.get(a.id) - this.rank.get(b.id)); c.lines = ls;
    for (const l of ls) {
      const sp = l.spine || (l.spine = spine(l, t.deck, 0.03)), hw = l.w / 2, out = hw + 1.6, k = SURFACE[l.kind], keep = (a, b) => { const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; return x >= x0 && x < x0 + CHUNK && z >= z0 && z < z0 + CHUNK; }; // each piece belongs to one square
      for (let i = 0; i + 1 < sp.length; i++) if (keep(sp[i], sp[i + 1])) { const o = p.length / 3; for (const q of [sp[i], sp[i + 1]]) for (const e of [-1, 1]) { p.push(q.x + q.rx * out * e - this.ox, q.y, q.z + q.rz * out * e - this.oz); nor.push(0, 1, 0); lane.push(out * e, hw, q.s, k); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      let i = 0; while (i + 1 < sp.length) { if (!keep(sp[i], sp[i + 1])) { i++; continue; } let e = i + 1; while (e + 1 < sp.length && keep(sp[e], sp[e + 1])) e++; const run = sp.slice(i, e + 1); if (k === 3) for (const q of [-0.84, 0.84]) steel.push(beam(run, q, 0.035, 0.02, 0.16)); const high = l.rise > 0.6, s0 = run[0].s, s1 = run[run.length - 1].s, piece = (ok, f) => { let from = null; for (let s = s0; ; s = Math.min(s1, (Math.floor(s / 2 + 1e-6) + 1) * 2)) { const on = s < s1 - 1e-6 && ok(s + 1e-3); if (on && from === null) from = s; if (!on && from !== null) { const q = [from]; for (let a = (Math.floor(from / 2 + 1e-6) + 1) * 2; a < s - 1e-6; a += 2) q.push(a); q.push(s); f(q.map(a => { const [x, z, rx, rz] = t.along(l, a); return { x, z, rx, rz, s: a, y: t.deck(l, a) + 0.03 }; })); from = null; } if (s >= s1 - 1e-6) break; } };
        if (!high && k !== 3) piece(s => t.bridged(l, s), q => stone.push(beam(q, 0, hw + 0.35, -1.4, -0.03))); for (const e of [-1, 1]) piece(s => t.guarded(l, s, e), q => { stone.push(beam(q, e * (hw + 0.25), 0.12, 0, 0.72), beam(q, e * (hw + 0.25), 0.17, 0.72, 0.85)); }); // the same walls that stop wheels in town.js
        if (high || (k === 3 && run.some(q => t.ground(q.x, q.z) < -0.3))) { stone.push(beam(run, 0, hw + 0.35, high ? -0.75 : -1.4, -0.03)); if (high) for (const q of run) if (q.y > 1.6 && Math.round(q.s / 6) % 4 === 0) stone.push(put(cyl(0.55, 0.6, q.y + 4, 10), q.x, q.y / 2 - 2.4, q.z)); } i = e; }
    }
    if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('lane', new THREE.Float32BufferAttribute(lane, 4)); g.setIndex(ix); const m = new THREE.Mesh(g, this.mat.road); m.receiveShadow = true; m.renderOrder = 0; m.userData.own = true; c.g.add(m); }
    for (const [list, mat] of [[stone, this.mat.stone], [steel, this.mat.rail]]) if (list.length) { const m = new THREE.Mesh(merge(list).translate(-this.ox, 0, -this.oz), mat); m.castShadow = m.receiveShadow = true; m.userData.own = true; c.g.add(m); }
  }
  /** what only shows close by: whole trees, shop boards, canopies, water tanks, rods, power poles */
  dress(c) {
    this.middle(c.i, c.j); const g = (c.detail = new THREE.Group()), t = this.town, slab = [], tank = [], rod = [], sign = []; c.g.add(g);
    for (const h of c.houses) { if (h.kind === 2) continue; const r = rng(3 + Math.floor(h.seed * 1e6)), H = h.floors * FLOOR, add = (lx, y, lz, sx, sy, sz, col = 0xb9b2a4) => { const [x, z] = c.world(h, lx, lz); slab.push({ x, y, z, rot: h.rot, s: [sx, sy, sz], c: col }); };
      add(0, H + PARAPET + 0.04, h.hz, h.hx * 2 + 0.14, 0.09, 0.2); add(0, H + PARAPET + 0.04, -h.hz, h.hx * 2 + 0.14, 0.09, 0.2); add(h.hx, H + PARAPET + 0.04, 0, 0.2, 0.09, h.hz * 2); add(-h.hx, H + PARAPET + 0.04, 0, 0.2, 0.09, h.hz * 2);
      if (h.stair) { const [lx, lz] = h.stair; add(lx, H + 2.36, lz, 3.1, 0.12, 3.7); if (r() < 0.8) { const [x, z] = c.world(h, lx, lz); tank.push({ x, z, y: H + 3.02, s: 0.85 + r() * 0.35 }); } }
      if (r() < 0.3 && h.floors < 5) for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { if (h.hx < 4 && !a) continue; const [x, z] = c.world(h, a * (h.hx - 0.2), b * (h.hz - 0.2)); rod.push({ x, z, y: H + PARAPET, rot: h.rot }); }
      const n = Math.max(1, Math.round((h.hx * 2) / 3.1)), w = (h.hx * 2) / n; const shop = h.kind === 1 && bays(h); if (shop) { add(0, FLOOR + 0.02, h.hz + 0.5, h.hx * 2, 0.11, 1.05, 0xb5aea0); add(0, 0.07, h.hz + 0.42, h.hx * 2, 0.16, 0.84, 0xb9b3a8); for (let k = 0; k < n; k++) { if (r() < 0.12) continue; const [x, z] = c.world(h, -h.hx + (k + 0.5) * w, h.hz + 0.98), [x2, z2] = [x, z]; sign.push({ x: x2, z: z2, y: FLOOR - 0.36 + r() * 0.06, rot: h.rot, w: w * 0.95, h: 0.66, k: shop[k] < 8 ? shop[k] * 4 + Math.floor(r() * 4) : 32 + Math.floor(r() * 16) }); if (h.floors > 1 && r() < 0.16) { const [a, b] = c.world(h, -h.hx + (k + 0.5) * w, h.hz + 0.16); sign.push({ x: a, z: b, y: FLOOR + 1.0, rot: h.rot, w: w * 0.98, h: 0.95, k: Math.floor(r() * 48) }); } } }
      else for (let f = 1; f < h.floors; f++) if (r() < 0.5) add(0, f * FLOOR - 0.02, h.hz + 0.09, h.hx * 2 + 0.05, 0.12, 0.2);
    }
    for (const h of c.houses) if (h.kind > USE.hall) {
      const name = t.markOf(h.id), H = h.floors * FLOOR, put3 = (lx, y, lz, sx, sy, sz, col) => { const [x, z] = c.world(h, lx, lz); slab.push({ x, y, z, rot: h.rot, s: [sx, sy, sz], c: col }); }, deep = 1.9, porch = h.kind !== USE.temple && !this.fronts.has(h.id) && t.wall(...c.world(h, 0, h.hz + 1.2), 3) < 1.5; let front = h.hz + 0.12;
      if (porch) { const roof = Math.min(H, FLOOR), n = Math.max(2, Math.round((h.hx * 2) / 3.1) + 1); put3(0, roof + 0.06, h.hz + deep / 2, h.hx * 2 + 0.3, 0.16, deep + 0.3, 0xcfc6b2); put3(0, 0.12, h.hz + deep / 2, h.hx * 2, 0.24, deep, 0xaaa398); for (let k = 0; k < n; k++) put3(-h.hx + 0.2 + ((h.hx * 2 - 0.4) * k) / (n - 1), roof / 2, h.hz + deep - 0.12, 0.26, roof, 0.26, 0xddd2b4); front = h.hz + deep + 0.18; }
      if (name) { const w = Math.min(9, Math.max(3.4, h.hx * 1.5)), m = new THREE.Mesh(this.geo.board, this.board(name, h.kind)), [x, z] = c.world(h, 0, front); m.scale.set(w, w / 8, 1); m.position.set(x - this.ox, (porch ? Math.min(H, FLOOR) : H) + 0.2 + w / 16, z - this.oz); m.rotation.y = h.rot; m.userData.paint = true; g.add(m); put3(0, (porch ? Math.min(H, FLOOR) : H) + 0.2 + w / 16, front - 0.06, w + 0.12, w / 8 + 0.12, 0.08, 0x55504a); }
    }
    for (const s of signsOf(t).get(`${c.i},${c.j}`) || []) { // a board reads from both sides: two sheets, back to back
      const y = t.ground(s.x, s.z), u = t.upazilaAt(s.x, s.z)?.bn.replace(' সদর', ''), mat = this.village(s.p, u && u !== s.p.bn ? u : ''), cx = Math.cos(s.rot), sz = -Math.sin(s.rot); for (const back of [0, 1]) { const m = new THREE.Mesh(this.geo.board, mat); m.scale.set(1.9, 0.83, 1); m.rotation.y = s.rot + back * Math.PI; m.position.set(s.x - this.ox + Math.sin(m.rotation.y) * 0.035, y + 2.25, s.z - this.oz + Math.cos(m.rotation.y) * 0.035); m.castShadow = !back; m.userData.paint = !back; g.add(m); }
      slab.push({ x: s.x, y: y + 2.25, z: s.z, rot: s.rot, s: [1.96, 0.89, 0.05], c: 0x8b8f8c }); for (const e of [-0.78, 0.78]) slab.push({ x: s.x + cx * e, y: y + 1.3, z: s.z + sz * e, rot: s.rot, s: [0.07, 2.7, 0.07], c: 0x9a9d99 });
    }
    this.furnish(c, g); const old = c.houses.filter(h => this.fronts.has(h.id)); this.instances(g, this.geo.gable, this.mat.plain, old, (d, h) => { const [x, z] = c.world(h, 0, h.hz - 0.24); d.position.set(x, h.floors * FLOOR + PARAPET, z); d.rotation.y = h.rot; d.scale.set(Math.min(1.25, h.hx / 6), 1, 1); });
    const wire = [], pole = []; for (const l of c.lines) { if (l.kind === 'rail' || l.w < 3.7 || l.kind === 'track' || l.rise > 0.6) continue; const side = l.id % 2 ? 1 : -1, sp = l.spine; let last = null; for (let s = 12; s < l.len; s += 34) { let k = 0; while (k + 2 < sp.length && sp[k + 1].s < s) k++; const a = sp[k], b = sp[k + 1], f = clamp((s - a.s) / (b.s - a.s || 1), 0, 1), nx = a.rx + (b.rx - a.rx) * f, nz = a.rz + (b.rz - a.rz) * f, m = Math.hypot(nx, nz) || 1, off = (l.w / 2 + 0.55) * side, q = { x: a.x + (b.x - a.x) * f + (nx / m) * off, z: a.z + (b.z - a.z) * f + (nz / m) * off, rot: Math.atan2(-nz / m, nx / m), s }; const here = q.x >= c.x0 && q.x < c.x0 + CHUNK && q.z >= c.z0 && q.z < c.z0 + CHUNK, o = t.roadAt(q.x, q.z, e => e !== l && e.kind !== 'rail'); if (t.wall(q.x, q.z, 1) < 0.25 || t.ground(q.x, q.z) < -0.2 || (o && o.d < o.line.w / 2 + 0.2)) continue; if (here) { pole.push(q); if (last && s - last.s < 75) for (const [e, y] of [[-0.75, 8.12], [0, 8.12], [0.75, 8.12], [-0.5, 7.25], [0.3, 7.2], [0.5, 7.15]]) { const P = (u, t2) => [u.x + Math.cos(u.rot) * e, y, u.z - Math.sin(u.rot) * e]; let v = P(last), z = P(q), prev = v; for (let i = 1; i <= 8; i++) { const h = i / 8, w = [v[0] + (z[0] - v[0]) * h, y - 4 * h * (1 - h) * (0.55 + (y < 7.5 ? 0.35 : 0)), v[2] + (z[2] - v[2]) * h]; wire.push(...prev, ...w); prev = w; } } } last = q; } }
    if (wire.length) { for (let i = 0; i < wire.length; i += 3) { wire[i] -= this.ox; wire[i + 2] -= this.oz; } const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); const m = new THREE.LineSegments(w, this.mat.wire); m.userData.own = true; g.add(m); }
    this.instances(g, this.geo.pole, this.mat.plain, pole, (d, o) => { d.position.set(o.x, 0, o.z); d.rotation.y = o.rot; }); this.instances(g, this.geo.tank, this.mat.plain, tank, (d, o) => { d.position.set(o.x, o.y, o.z); d.scale.setScalar(o.s); }); this.instances(g, this.geo.rod, this.mat.plain, rod, (d, o) => { d.position.set(o.x, o.y, o.z); d.rotation.y = o.rot; });
    const m = this.instances(g, this.geo.slab, this.mat.stone, slab, (d, o) => { d.position.set(o.x, o.y, o.z); d.rotation.y = o.rot; d.scale.set(...o.s); }); if (m) slab.forEach((o, i) => m.setColorAt(i, WHITE.clone().setHex(o.c).multiplyScalar(1.6))); this.instances(g, this.geo.board, this.mat.sign, sign, (d, o) => { d.position.set(o.x, o.y, o.z); d.rotation.y = o.rot; d.scale.set(o.w, o.h, 1); }, { extra: { which: o => o.k } });
  }
  /** kerbs, lamps, benches, flowers: see furniture.js */
  furnish(c, g) {
    const o = furnish(this.town, c.i, c.j), k = this.geo.street, m = this.mat, turn = (d, q) => { d.position.set(q.x, 0, q.z); d.rotation.y = q.rot; }, grow = (d, q) => { d.position.set(q.x, q.mid ? 0.12 : 0, q.z); d.rotation.y = q.turn; d.scale.setScalar(q.size); };
    this.instances(g, k.kerb, m.plain, o.kerb, turn, { shadow: false }); this.instances(g, k.strip, m.strip, o.strip, (d, q) => { turn(d, q); d.position.y = 0.06; }, { shadow: false }); this.instances(g, k.lamp, m.plain, o.lamp.filter(q => !q.two), turn); this.instances(g, k.lamp2, m.plain, o.lamp.filter(q => q.two), turn); this.instances(g, k.bench, m.stone, o.bench, turn); for (const n of [4, 6, 7]) this.instances(g, k['bush' + n], m.bush, o.bush.filter(q => q.k === n), grow, { shadow: false });
    this.instances(g, k.monument, m.stone, o.monument, turn); this.instances(g, k.frame, m.plain, o.sheet, turn); for (let n = 0; n < 4; n++) this.instances(g, k.sheet, (m.ads ||= ads())[n], o.sheet.filter(q => q.k === n), turn, { shadow: false });
    this.wood(c, g, 1, o.young); this.wasAt.x = 1e9;
  }
  wood(c, group, k, of) { // the trees of one kind in a square, all of them far off at first
    if (!of.length) return; const far = this.instances(group, this.trees[k][2], this.trees[k][4], of, (d, o) => { d.position.set(o.x, 0, o.z); d.rotation.y = o.turn; d.scale.setScalar(o.size); }, { shadow: false }); of = of.map((o, n) => ({ x: o.x, z: o.z, n })); c.woods.push({ k, of, far, group, now: '', all: far.instanceMatrix.array.slice() });
  }
  /** trees near by are drawn whole, those behind them lighter, and the rest as a few cards; every tree once */
  sortTrees(eye) {
    this.wasAt = { x: eye.x, z: eye.z }; const R = this.reach; for (const c of this.chunks.values()) { const d = Math.hypot(Math.max(0, Math.abs(eye.x - c.x0 - 64) - 64), Math.max(0, Math.abs(eye.z - c.z0 - 64) - 64)); if (d > R[1] + 8 && c.woods.every(o => !o.now)) continue;
      for (const o of c.woods) { const s = byDistance(o.of, eye, R), now = s[0].length + s[1].length ? s[0].map(t => t.n) + '|' + s[1].map(t => t.n) : ''; if (now === o.now) continue; o.now = now; const [w, l, , wm, lm] = this.trees[o.k], [lw, ll] = this.lite[o.k];
        const fill = (m, list) => { m.count = list.length; m.visible = !!list.length; list.forEach((t, n) => m.instanceMatrix.array.set(o.all.subarray(t.n * 16, t.n * 16 + 16), n * 16)); m.instanceMatrix.needsUpdate = true; }, set = (key, geo, mat, list, shadow) => { let m = o[key]; if (!m) { if (!list.length) return; m = o[key] = new THREE.InstancedMesh(geo, mat, o.of.length); m.castShadow = shadow; m.receiveShadow = true; m.boundingSphere = o.far.boundingSphere; o.group.add(m); } fill(m, list); };
        set('w0', w, wm, s[0], true); set('l0', l, lm, s[0], true); set('w1', lw, wm, s[1], false); set('l1', ll, lm, s[1], false); fill(o.far, s[2]); } }
  }
  free(o) { o.traverse(m => { if (m.isInstancedMesh) m.dispose(); if (m.userData.own) m.geometry.dispose(); if (m.userData.paint) { m.material.map.dispose(); m.material.dispose(); } }); o.removeFromParent(); }
  /** `work`: how many squares may be made in one go */
  update(at, time, work = 1) {
    const eye = { x: at.x + this.origin.x, y: at.y, z: at.z + this.origin.z };
    this.time.value = time; this.mat.wire.opacity = 0.8 * (1 - 0.75 * smooth(15, 60, eye.y)); for (const m of this.leaves) m.userData.time.value = time; const t = this.town, [ci, cj] = t.chunkOf(eye.x, eye.z), F = this.far; let todo = [];
    for (let j = cj - F; j <= cj + F; j++) for (let i = ci - F; i <= ci + F; i++) { if (i < 0 || j < 0 || i >= t.cols || j >= t.rows) continue; const dx = Math.max(0, Math.abs(eye.x - (t.X0 + (i + 0.5) * CHUNK)) - 64), dz = Math.max(0, Math.abs(eye.z - (t.Z0 + (j + 0.5) * CHUNK)) - 64), d = Math.hypot(dx, dz, Math.max(0, eye.y - 60)), k = i * 4096 + j, c = this.chunks.get(k); if (!c) { if (Math.hypot(dx, dz) < F * CHUNK) todo.push([d, i, j, k]); } else if (!c.detail && d < this.near * CHUNK) todo.push([d + 40, c]); else if (c.detail && d > this.near * CHUNK + 40) { this.free(c.detail); c.woods = c.woods.filter(o => o.group !== c.detail); c.detail = null; } }
    todo.sort((a, b) => a[0] - b[0]); for (const o of todo.slice(0, work)) if (o.length === 2) this.dress(o[1]); else { const c = this.build(o[1], o[2]); this.chunks.set(o[3], c); }
    if (todo.length || Math.hypot(eye.x - this.wasAt.x, eye.z - this.wasAt.z) > 4) this.sortTrees(eye);
    this.shops?.update(this, eye);
    for (const [k, c] of this.chunks) if (Math.max(Math.abs(c.i - ci), Math.abs(c.j - cj)) > F + 1) { this.free(c.g); this.chunks.delete(k); } return todo.length;
  }
}
