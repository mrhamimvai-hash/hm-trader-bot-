/** The lobby picture: the chosen character, live in 3D, in front of a still of Mymensingh (public/ui/stage.webp). Cheap enough to keep a phone cool. */
import * as THREE from 'three'; import { Actors } from './actors.js';
const FOV = 34, WIDE = 2.4, RAD = Math.PI / 180; // how the still was rendered: field of view and shape
export class Stage {
  constructor(people, picture, env, quality) {
    const s = (this.scene = new THREE.Scene()); this.cast = new Actors(s, people, 99); this.pic = picture; picture.colorSpace = THREE.SRGBColorSpace; s.background = picture; s.environment = env; s.environmentIntensity = 0.55;
    const l = new THREE.DirectionalLight(0xffe2b4, 3.9); l.position.set(0.62, 0.5, 0.35).multiplyScalar(9); l.castShadow = quality.shadow > 0; Object.assign(l.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 20 }); l.shadow.mapSize.setScalar(1024); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; s.add(l, l.target, new THREE.HemisphereLight(0xc5d6ea, 0x6a5c3a, 0.7));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 })); floor.receiveShadow = true; s.add(floor);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50); this.camera.position.set(0.54, 1.3, 4.47); this.camera.lookAt(0, 0.9, 0); this.turn = this.push = 0; this.shift = 0;
  }
  /** cut the still to the screen the way the camera sees it, so the ground stays under the feet */
  resize(w, h) { const a = w / h, x = Math.min(1, a / WIDE), y = Math.min(1, WIDE / a); this.pic.repeat.set(x, y); this.pic.offset.set((1 - x) / 2, (1 - y) / 2); this.camera.aspect = a; this.camera.fov = (Math.atan(Math.tan((FOV / 2) * RAD) * y) * 2) / RAD; this.camera.updateProjectionMatrix(); }
  show(char, skin) { this.hero?.dispose(); const h = (this.hero = this.cast.make(char)); h.skin = skin; h.mode = 'show'; h.detail(0); h.mesh.castShadow = true; h.p = { id: -1, char, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, alive: true, grounded: true, state: 'ground', weapons: [{ id: char === 'eagle' ? 'sr' : char === 'maya' ? 'sg' : 'ar' }, null], cur: 0, lastShot: -9, reloadT: 0, healT: 0 }; }
  /** a finger turns the character; left alone, it comes back round */
  drag(dx) { this.turn += dx * 0.011; this.push = 2.5; }
  frame(dt, time) { if (!this.hero) return; if ((this.push -= dt) < 0) { this.turn = Math.atan2(Math.sin(this.turn), Math.cos(this.turn)); this.turn *= Math.exp(-dt * 3); } this.hero.p.yaw = Math.PI - 0.12 + this.turn; this.hero.update(this.hero.p, this.hero.p, dt, time); }
  dispose() { this.hero?.dispose(); this.hero = null; }
}
