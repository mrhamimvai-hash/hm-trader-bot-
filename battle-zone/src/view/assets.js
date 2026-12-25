import * as THREE from 'three';
import { CHARS, WEAPONS } from '../sim/config.js';
import { readTown } from '../sim/town.js';
import { readCars } from './cars.js';
import { readRooms } from './rooms.js';
import { loadGun } from './guns.js';
import { readHuman, readRig, humanMaterial } from './humans.js'; import { readStreet, streetMaterial } from './street.js'; import { WHO } from '../sim/folk.js'; import { keepers } from './shops.js';

const COLOR = ['sky', 'lawn', 'asphalt', 'dirt', 'sand', 'rock', 'bark', 'tin', 'brick', 'plaster', 'concrete', 'planks', 'hay', 'rain', 'mango', 'bamboo', 'fronds', 'plants'];
const NORMAL = ['n_ground', 'n_rock', 'n_bark', 'n_rough', 'n_cloth', 'n_wall', 'n_brick', 'n_planks', 'n_tin', 'n_plaster'];
/** the one-file build (tools/onefile.mjs) carries its files inside the page */
export const file = p => window.__FILES?.[p] || import.meta.env.BASE_URL + p;

/** light on the people made from photographs, out in the match */
const PHOTO = { base: 0.72, sun: 0.3 };
/** the detail of a vehicle; a phone gets it at half the size */
async function picture(tl, name) {
  const t = await tl.loadAsync(file(name)), i = t.image; t.anisotropy = 8; if (!matchMedia('(pointer: coarse)').matches) return t;
  const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; return t;
}
export async function loadAssets(onProgress) {
  const tex = {}, people = {}, rooms = {}; let cars; const ids = Object.keys(CHARS), guns = Object.keys(WEAPONS).filter(k => k !== 'fist'), bin = async n => { const r = await fetch(file(`humans/${n}.bin`)); if (!r.ok) throw new Error(n); return r.arrayBuffer(); }; let done = 0, rig; const all = COLOR.length + NORMAL.length + ids.length * 4 + guns.length + 3, tick = () => onProgress(++done / all);
  const tl = new THREE.TextureLoader();
  await Promise.all([
    ...[...COLOR, ...NORMAL].map(async n => {
      const t = await tl.loadAsync(file(`tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 6; t.name = n; if (!n.startsWith('n_')) t.colorSpace = THREE.SRGBColorSpace;
      if (['rain', 'mango', 'bamboo', 'fronds', 'plants'].includes(n)) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      tex[n] = t; tick();
    }),
    (async () => { const r = await fetch(file('models/cars.bin')); if (!r.ok) throw new Error('cars'); cars = readCars(await r.arrayBuffer()); await Promise.all(Object.entries(cars).map(async ([k, d]) => { d.pic = await picture(tl, `models/car_${k}.webp`); })); tick(); })(),
    (async () => { const r = await fetch(file('models/rooms.bin')); if (!r.ok) throw new Error('rooms'); rooms.shapes = readRooms(await r.arrayBuffer()); [rooms.map, rooms.normal] = await Promise.all(['rooms', 'rooms_n'].map(n => tl.loadAsync(file(`models/${n}.webp`)))); for (const t of [rooms.map, rooms.normal]) { t.flipY = false; t.anisotropy = 8; } rooms.map.colorSpace = THREE.SRGBColorSpace; tick(); })(),
    ...guns.map(async k => { const [b, t] = await Promise.all([fetch(file(`models/gun_${k}.bin`)).then(r => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); }), picture(tl, `models/gun_${k}.webp`)]); loadGun(k, b, t); tick(); }),
    (async () => { rig = readRig(await bin('rig')); tick(); })(),
    ...ids.map(async id => {
      const skin = async (n, colour) => { const t = await tl.loadAsync(file(`humans/${n}.webp`)); t.flipY = false; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; tick(); return t; };
      const [mesh, map, normal, head] = await Promise.all([bin(id).then(b => { tick(); return readHuman(b); }), skin(id, true), skin(id + '_n'), skin(id + '_head', true)]); head.flipY = true; head.anisotropy = 4; people[id] = { mesh, head, material: humanMaterial(map, normal, false, CHARS[id].photo ? PHOTO : null) };
    }),
  ]);
  for (const id of ids) people[id].rig = rig;
  return { tex, people, cars, rooms };
}
/** rickshaws, autos and people of the streets */
async function loadStreet() {
  const tl = new THREE.TextureLoader(), get = async n => { const r = await fetch(file(n)); if (!r.ok) throw new Error(n); return r.arrayBuffer(); }, kinds = {}, people = {}, rig = get('humans/rig.bin').then(readRig);
  await Promise.all([...['rickshaw', 'auto'].map(async k => { const [b, t] = await Promise.all([get(`street/${k}.bin`), picture(tl, `street/${k}.webp`)]); kinds[k] = [readStreet(b), streetMaterial(t)]; }),
    ...WHO.map(async n => { const [b, t, nm] = await Promise.all([get(`street/${n}.bin`), picture(tl, `street/${n}.webp`), picture(tl, `street/${n}_n.webp`)]); t.flipY = nm.flipY = false; t.colorSpace = THREE.SRGBColorSpace; people[n] = { mesh: readHuman(b), rig: await rig, material: humanMaterial(t, nm, false, PHOTO) }; })]);
  return { kinds, people };
}
/** the district of the roaming mode; loaded when somebody goes there for the first time */
let town = null;
export function loadTown() { return (town ||= (async () => { const get = async n => { const r = await fetch(file(`town/${n}`)); if (!r.ok) throw new Error(n); return r; }; const [bin, js, walls, street, atlas, goods] = await Promise.all([get('town.bin').then(r => r.arrayBuffer()), get('town.json').then(r => r.json()), new THREE.TextureLoader().loadAsync(file('town/walls.webp')), loadStreet(), get('shops.json').then(r => r.json()), picture(new THREE.TextureLoader(), 'town/shops.webp')]); return { town: readTown(bin, js), walls: walls.image, street, shops: { atlas, map: goods, keepers: keepers(street.people) } }; })().catch(e => { town = null; throw e; })); }
