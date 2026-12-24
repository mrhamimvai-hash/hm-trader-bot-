/** The lobby picture: the chosen character, live in 3D, in front of a still of Mymensingh (public/ui/stage.webp). Cheap enough to keep a phone cool. */
import * as THREE from 'three'; import { Actors } from './actors.js'; import { file } from './assets.js'; import { humanMaterial } from './humans.js';
const BIG = 1.98, FOV = 34, WIDE = 2.4, RAD = Math.PI / 180; // how the still was rendered: field of view and shape; BIG: the people from photographs stand a little closer, all as tall on the screen as someone of this height
/** the people made from photographs: size of the front picture, where the person stands in it (pixels), and how tall they are (metres) */
export const FRONT = { neel: { w: 925, h: 2005, left: 12, right: 913, top: 18, feet: 1999, tall: 1.83 }, shuvro: { w: 786, h: 1982, left: 12, right: 774, top: 32, feet: 1976, tall: 1.86 } };
/** how much of the photograph is seen when the person is turned by an angle: all of it from the front, none from the side */
export const facing = a => { const x = Math.min(1, Math.max(0, (Math.abs(a) - 0.05) / 0.17)); return 1 - x * x * (3 - 2 * x); };
/** a picture shown smaller than it is loses its fine lines: take a finer level of it and bring the edges back */
function crisp(m) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 px = texture2D(map, vMapUv, -0.8), soft = texture2D(map, vMapUv, 1.2); px.rgb = clamp(px.rgb + (px.rgb - soft.rgb) * 0.45 * smoothstep(0.9, 1.0, soft.a), 0.0, 1.0); diffuseColor *= px;'); }; return m; }
export class Stage {
  constructor(people, picture, env, quality) {
    const s = (this.scene = new THREE.Scene()); this.cast = new Actors(s, people, 99); this.pic = picture; picture.colorSpace = THREE.SRGBColorSpace; s.background = picture; s.environment = env; s.environmentIntensity = 0.55;
    const l = new THREE.DirectionalLight(0xffe2b4, 3.9); l.position.set(0.62, 0.5, 0.35).multiplyScalar(9); l.castShadow = quality.shadow > 0; Object.assign(l.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 20 }); l.shadow.mapSize.setScalar(1024); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; s.add(l, l.target, new THREE.HemisphereLight(0xc5d6ea, 0x6a5c3a, 0.7));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 })); floor.receiveShadow = true; s.add(floor);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50); this.camera.position.set(0.54, 1.3, 4.47); this.camera.lookAt(0, 0.9, 0); this.turn = this.push = 0; this.shift = 0;
  }
  /** cut the still to the screen the way the camera sees it, so the ground stays under the feet */
  resize(w, h) { const a = w / h, x = Math.min(1, a / WIDE), y = Math.min(1, WIDE / a); this.pic.repeat.set(x, y); this.pic.offset.set((1 - x) / 2, (1 - y) / 2); this.camera.aspect = a; this.camera.fov = (Math.atan(Math.tan((FOV / 2) * RAD) * y) * 2) / RAD; this.camera.updateProjectionMatrix(); }
  show(char, skin) { this.hero?.dispose(); const h = (this.hero = this.cast.make(char)); h.skin = skin; h.mode = 'show'; h.detail(0); h.mesh.castShadow = true; this.front?.removeFromParent(); this.front = null; if (FRONT[char]) this.photo(char, h); h.p = { id: -1, char, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, alive: true, grounded: true, state: 'ground', weapons: [{ id: char === 'eagle' ? 'sr' : char === 'maya' ? 'sg' : 'ar' }, null], cur: 0, lastShot: -9, reloadT: 0, healT: 0 }; }
  /** lit as in the photograph; the photograph itself stands in the body and shows while the person faces us */
  photo(char, h) {
    const f = FRONT[char], k = f.tall / (f.feet - f.top), kit = h.mesh.material; h.mesh.material = (this.lit ||= {})[char] ||= Object.assign(humanMaterial(kit.map, kit.normalMap, true, { base: 1, sun: 0 }), { toneMapped: false });
    const card = (this.cards ||= {})[char] ||= (() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(f.w * k, f.h * k).translate((f.w / 2 - (f.left + f.right) / 2) * k, (f.feet - f.h / 2) * k, 0), crisp(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))); m.renderOrder = 3; m.visible = false; new THREE.TextureLoader().load(file(`humans/${char}_front.webp`), t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.material.map = t; m.material.needsUpdate = true; m.userData.ready = true; }); return m; })();
    card.scale.setScalar(BIG / f.tall); h.root.scale.setScalar(BIG / f.tall); this.front = card; this.scene.add(card);
  }
  /** a finger turns the character; left alone, it comes back round */
  drag(dx) { this.turn += dx * 0.011; this.push = 2.5; }
  frame(dt, time) { if (!this.hero) return; if ((this.push -= dt) < 0) { this.turn = Math.atan2(Math.sin(this.turn), Math.cos(this.turn)); this.turn *= Math.exp(-dt * 3); } this.hero.p.yaw = Math.PI - 0.12 + this.turn; this.hero.update(this.hero.p, this.hero.p, dt, time); const c = this.front; if (!c) return; const see = c.userData.ready ? facing(Math.atan2(Math.sin(this.turn), Math.cos(this.turn))) : 0, m = this.hero.mesh.material; c.visible = see > 0; c.material.opacity = see; c.rotation.y = this.hero.p.yaw + Math.PI; m.colorWrite = m.depthWrite = see < 0.999; }
  dispose() { this.hero?.dispose(); this.hero = null; for (const m of Object.values(this.lit || {})) m.dispose(); for (const c of Object.values(this.cards || {})) { c.removeFromParent(); c.geometry.dispose(); c.material.map?.dispose(); c.material.dispose(); } this.cards = this.lit = this.front = null; }
}
