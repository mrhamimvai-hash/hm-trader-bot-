import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const COLOR = ['grass', 'dirt', 'sand', 'rock', 'bark', 'tin', 'brick', 'plaster', 'concrete', 'planks', 'hay', 'leaves', 'bamboo', 'palm', 'tuft'];
const NORMAL = ['n_ground', 'n_rock', 'n_bark', 'n_rough', 'n_cloth'];
/** the one-file build (tools/onefile.mjs) carries its files inside the page */
const file = p => window.__FILES?.[p] || import.meta.env.BASE_URL + p;

export async function loadAssets(onProgress) {
  const tex = {}, models = {}; let done = 0; const all = COLOR.length + NORMAL.length + 2, tick = () => onProgress(++done / all);
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all([
    ...[...COLOR, ...NORMAL].map(async n => {
      const t = await tl.loadAsync(file(`tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 6; if (!n.startsWith('n_')) t.colorSpace = THREE.SRGBColorSpace;
      if (['leaves', 'bamboo', 'palm', 'tuft'].includes(n)) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      tex[n] = t; tick();
    }),
    ...['adventurer', 'hooded_adventurer'].map(async n => { models[n] = await gl.loadAsync(file(`models/${n}.glb`)); tick(); }),
  ]);
  return { tex, models };
}
