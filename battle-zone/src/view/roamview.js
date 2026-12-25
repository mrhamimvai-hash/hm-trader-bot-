import * as THREE from 'three'; import { TownView, wallStack } from './townview.js'; import { Crops } from './crops.js';
/** the real district as the scene of a visit; what is drawn moves along when 0, 0 of the world does */
export function buildRoamView(scene, world, tex, { walls, shops }, quality) {
  const v = new TownView(scene, world.town, tex, wallStack(walls), { near: 1, far: quality.view, trees: quality.trees }), here = () => { if (v.origin.x !== world.ox || v.origin.z !== world.oz) v.setOrigin(world.ox, world.oz); }; if (shops) v.setShops({ ...shops, range: quality.shops }); here(); const crops = new Crops(v.root, world.town, tex, quality), sow = (p, t, n) => crops.update({ x: p.x + world.ox, y: p.y, z: p.z + world.oz }, { x: world.ox, z: world.oz }, t, n);
  return { town: v, fog: 1.62 / (quality.view * 128), update(t, p, eye = p) { here(); if (!v.update(eye, t, 1) || Math.random() < 0.5) sow(p, t, 1); }, /** one more piece of what stands around p; how many are still missing */ fill(p) { here(); sow(p, 0, 3); return v.update(p, 0, 1); } };
}
