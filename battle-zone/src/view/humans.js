import * as THREE from 'three';

const TYPE = { u2: Uint16Array, i1: Int8Array, u1: Uint8Array };
function open(buf) { const v = new DataView(buf), n = v.getUint32(4, true); return { meta: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), at: 8 + n }; }

/** the mesh of one person: one set of vertices, three levels of detail */
export function readHuman(buf) {
  const { meta, at } = open(buf), a = {}; for (const [n, t, o, c] of meta.arrays) a[n] = new TYPE[t](buf, at + o, c);
  const P = new Float32Array(meta.count * 3); for (let i = 0; i < P.length; i++) P[i] = meta.lo[i % 3] + (a.position[i] / 65535) * (meta.hi[i % 3] - meta.lo[i % 3]);
  const at3 = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(a.normal, 3, true), uv: new THREE.BufferAttribute(a.uv, 2, true), skinIndex: new THREE.BufferAttribute(a.skinIndex, 4), skinWeight: new THREE.BufferAttribute(a.skinWeight, 4, true), rough: new THREE.BufferAttribute(a.rough, 1, true) }; if (a.ao) at3.ao = new THREE.BufferAttribute(a.ao, 1, true); // daylight, only in the newer people
  const lods = [0, 1, 2].map(i => { const g = new THREE.BufferGeometry(); for (const k in at3) g.setAttribute(k, at3[k]); g.setIndex(new THREE.BufferAttribute(a['index' + i], 1)); return g; });
  return { bones: meta.bones, lods };
}
export function readRig(buf) { const { meta, at } = open(buf); return { ...meta, data: new Int16Array(buf.slice(at)) }; }

const v = a => new THREE.Vector3(...a);
function basis(d, side) { const y = d.clone().normalize(), z = side.clone().cross(y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); }
/**
 * Bones for this person, turned so that the clips fit without change: in the clips' own rest pose a bone has rotation q and points
 * along d; here it points along another direction, so its rest rotation is q turned from d to that direction.
 */
export function makeSkeleton(human, rig) {
  const at = Object.fromEntries(human.bones.map(([n, , h, t]) => [n, { h: v(h), d: v(t).sub(v(h)).normalize() }])), world = {}, bones = {};
  const across = s => at['Index2' + s].h.clone().sub(at['Pinky2' + s].h).normalize();
  human.bones.forEach(([n, parent], i) => {
    const r = rig.bind[rig.names.indexOf(n)], s = n.at(-1), still = /^(Body|Hips|Abdomen|Torso|Chest|Neck|Head|Shoulder|Foot|PT)/.test(n), hand = /^(Wrist|Index|Middle|Ring|Pinky)/.test(n), turn = still ? new THREE.Quaternion() : hand ? basis(at[n].d, across(s)).multiply(basis(v(r.d), v(rig.across[s])).invert()) : new THREE.Quaternion().setFromUnitVectors(v(r.d), at[n].d);
    const w = (world[n] = turn.multiply(new THREE.Quaternion(...r.q))), b = (bones[n] = new THREE.Bone()); b.name = n;
    if (parent) { const pi = world[parent].clone().invert(); b.position.copy(at[n].h).sub(at[parent].h).applyQuaternion(pi); b.quaternion.copy(pi.multiply(w)); bones[parent].add(b); } else { b.position.copy(at[n].h); b.quaternion.copy(w); }
  });
  bones.Body.updateMatrixWorld(true); return bones;
}
const cache = new Map();
export function makeClips(human, rig) {
  const at = n => human.bones.find(b => b[0] === n)[2], gap = (a, b) => Math.hypot(...at(a).map((x, i) => x - at(b)[i])), body = human.bones[0][2], k = (gap('UpperLegL', 'LowerLegL') + gap('LowerLegL', 'FootL')) / rig.hip, key = k.toFixed(4) + body; if (cache.has(key)) return cache.get(key); const w = 3 + rig.names.length * 4;
  const clips = rig.clips.map(c => {
    const t = Float32Array.from({ length: c.frames }, (_, f) => (f / (c.frames - 1)) * c.duration), tracks = []; const pos = new Float32Array(c.frames * 3); for (let f = 0; f < c.frames; f++) for (let i = 0; i < 3; i++) pos[f * 3 + i] = body[i] + (rig.data[c.at + f * w + i] / 8000) * k; tracks.push(new THREE.VectorKeyframeTrack('Body.position', t, pos));
    rig.names.forEach((n, i) => { const q = new Float32Array(c.frames * 4); for (let f = 0; f < c.frames; f++) for (let j = 0; j < 4; j++) q[f * 4 + j] = rig.data[c.at + f * w + 3 + i * 4 + j] / 32767; for (let f = 1; f < c.frames; f++) { let d = 0; for (let j = 0; j < 4; j++) d += q[f * 4 + j] * q[f * 4 - 4 + j]; if (d < 0) for (let j = 0; j < 4; j++) q[f * 4 + j] *= -1; } tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, q)); });
    const clip = new THREE.AnimationClip(c.name, c.duration, tracks); clip.stride = (c.stride || 0) * k * rig.hip; return clip;
  });
  // the legs are not as long as in the model the clips were made for: put the lowest foot of each clip back on the ground
  const root = new THREE.Group(), bones = makeSkeleton(human, rig), foot = Math.min(...['L', 'R'].map(s => human.bones.find(b => b[0] === 'Foot' + s)[2][1])), p = new THREE.Vector3(); root.add(bones.Body);
  const shift = c => { let low = 9; const set = f => { for (const t of c.tracks) { const [n, q] = t.name.split('.'), s = t.getValueSize(); bones[n][q].fromArray(t.values, f * s); } root.updateMatrixWorld(true); }; for (let f = 0; f < c.tracks[0].times.length; f++) { set(f); for (const s of 'LR') low = Math.min(low, p.setFromMatrixPosition(bones['Foot' + s].matrixWorld).y); } return foot - low; };
  const idle = shift(clips.find(c => c.name === 'Idle_Neutral')); for (const c of clips) { const d = /Death|Leap|Jump/.test(c.name) ? idle : shift(c), v = c.tracks[0].values; for (let i = 1; i < v.length; i += 3) v[i] += d; }
  cache.set(key, clips); return clips;
}

/** skin, cloth, hair and gear in one draw call; the roughness of each part travels with its vertices */
/**
 * `photo`: for people whose colours are photographs, which already hold the soft light of a studio. A second, hard light on top makes them look
 * painted, so most of what is seen is the photograph itself; `sun` is the share of the light of the place, `base` that of the photograph.
 */
export function humanMaterial(map, normalMap, soft = false, photo = null) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, alphaToCoverage: soft });
  m.onBeforeCompile = s => {
    if (photo) Object.assign(s.uniforms, { uBase: { value: photo.base }, uSun: { value: photo.sun } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough, ao; varying float vR, vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = rough; vL = ao;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vR, vL;${photo ? ' uniform float uBase, uSun;' : ''}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vR;')
      // light travels a little way through skin: the edge of a shadow on it is red, not grey
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float isSkin = 1. - smoothstep(.006, .012, abs(vR - .502));
        #if NUM_DIR_LIGHTS > 0
          float sN = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += isSkin * diffuseColor.rgb * directionalLights[0].color * RECIPROCAL_PI * vec3(.17, .06, .035) * smoothstep(-.45, .1, sN) * (1. - smoothstep(.1, .6, sN));
        #endif
        if (vL > .001) { // corners get less of the sky; blood keeps the shade on skin warm; cloth is a little brighter along its edge
          vec3 sky = mix(vec3(vL), pow(vec3(vL), vec3(.72, 1.08, 1.12)), isSkin); reflectedLight.indirectDiffuse *= sky; reflectedLight.indirectSpecular *= clamp(vL * 1.35 - .2, 0., 1.);
          float isCloth = smoothstep(.70, .74, vR), rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); reflectedLight.indirectDiffuse += isCloth * rim * vL * diffuseColor.rgb * .35;
        }${photo ? `
        float deep = mix(.36, 1., smoothstep(0., .8, vL)), up = .92 + .12 * dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
        reflectedLight.directDiffuse *= uSun; reflectedLight.directSpecular *= uSun; reflectedLight.indirectSpecular *= uSun; reflectedLight.indirectDiffuse = diffuseColor.rgb * uBase * deep * up;` : ''}`);
  };
  if (photo) m.customProgramCacheKey = () => 'photo'; return m;
}
export function makeHuman(human, rig, material) {
  const root = new THREE.Group(), bones = makeSkeleton(human, rig), list = human.bones.map(b => bones[b[0]]); root.add(bones.Body); const mesh = new THREE.SkinnedMesh(human.lods[0], material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh); root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4()); return { root, bones, mesh };
}
