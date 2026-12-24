import * as THREE from 'three';
import { CHARS } from '../sim/config.js';
import { readCars } from './cars.js';
import { readHuman, readRig, humanMaterial } from './humans.js';

const COLOR = ['grass', 'dirt', 'sand', 'rock', 'bark', 'tin', 'brick', 'plaster', 'concrete', 'planks', 'hay', 'leaves', 'bamboo', 'palm', 'tuft'];
const NORMAL = ['n_ground', 'n_rock', 'n_bark', 'n_rough', 'n_cloth'];
/** the one-file build (tools/onefile.mjs) carries its files inside the page */
export const file = p => window.__FILES?.[p] || import.meta.env.BASE_URL + p;

export async function loadAssets(onProgress) {
  const tex = {}, people = {}; let cars; const ids = Object.keys(CHARS), bin = async n => { const r = await fetch(file(`humans/${n}.bin`)); if (!r.ok) throw new Error(n); return r.arrayBuffer(); }; let done = 0, rig; const all = COLOR.length + NORMAL.length + ids.length * 3 + 2, tick = () => onProgress(++done / all);
  const tl = new THREE.TextureLoader();
  await Promise.all([
    ...[...COLOR, ...NORMAL].map(async n => {
      const t = await tl.loadAsync(file(`tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 6; if (!n.startsWith('n_')) t.colorSpace = THREE.SRGBColorSpace;
      if (['leaves', 'bamboo', 'palm', 'tuft'].includes(n)) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      tex[n] = t; tick();
    }),
    (async () => { const r = await fetch(file('models/cars.bin')); if (!r.ok) throw new Error('cars'); cars = readCars(await r.arrayBuffer()); tick(); })(),
    (async () => { rig = readRig(await bin('rig')); tick(); })(),
    ...ids.map(async id => {
      const skin = async (n, colour) => { const t = await tl.loadAsync(file(`humans/${n}.webp`)); t.flipY = false; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; tick(); return t; };
      const [mesh, map, normal] = await Promise.all([bin(id).then(b => { tick(); return readHuman(b); }), skin(id, true), skin(id + '_n')]); people[id] = { mesh, material: humanMaterial(map, normal) };
    }),
  ]);
  for (const id of ids) people[id].rig = rig;
  return { tex, people, cars };
}
