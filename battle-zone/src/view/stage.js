/** The lobby picture: the chosen character, a photograph from every side, in front of a still of Mymensingh (public/ui/stage.webp). Cheap enough to keep a phone cool. */
import * as THREE from 'three'; import { Actors } from './actors.js'; import { file } from './assets.js';
const BIG = 1.98, FOV = 34, WIDE = 2.4, RAD = Math.PI / 180; // how the still was rendered: field of view and shape; BIG: the people from photographs stand a little closer, all as tall on the screen as someone of this height
/** the people made from photographs: size of the front picture, where the person stands in it (pixels), and how tall they are (metres) */
export const FRONT = { neel: { w: 925, h: 2005, left: 12, right: 913, top: 18, feet: 1999, tall: 1.83 }, shuvro: { w: 786, h: 1982, left: 12, right: 774, top: 32, feet: 1976, tall: 1.86 } };
/** how much of the large front photograph lies over the smaller view under it: all of it facing us, none as soon as the person turns */
export const facing = a => { const x = Math.min(1, Math.max(0, (Math.abs(a) - 0.006) / 0.036)); return 1 - x * x * (3 - 2 * x); };
/** which of n views, evenly round, is nearest to an angle */
export const viewAt = (a, n) => ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;
/** humans/<id>_turn.bin (tools/people/turnpack.py): cut-out photographs all the way round; places and sizes in metres from the ground between the feet */
export function readTurn(b) { const n = new DataView(b).getUint32(0, true), at = 4 + n; return JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))).map(([left, bottom, w, h, a, len]) => ({ left, bottom, w, h, data: new Uint8Array(b, at + a, len) })); }
/** the views of one person; only the few near the one being seen are kept unpacked */
class Views {
  constructor(id) { this.kept = new Map(); this.list = null; this.gone = false; fetch(file(`humans/${id}_turn.bin`)).then(r => r.arrayBuffer()).then(b => { if (!this.gone) this.list = readTurn(b); }).catch(() => {}); }
  /** the picture of view i, or null while it is being unpacked; the next ones on either side are fetched ahead */
  get(i, way = 1) {
    const n = this.list.length; for (const k of [0, 1, 2, 3, 4, -1, -2]) this.open((i + k * way + n) % n); const t = this.kept.get(i); if (t?.isTexture) { this.kept.delete(i); this.kept.set(i, t); }
    for (const [k, x] of this.kept) { if (this.kept.size <= 14) break; if (x?.isTexture && x !== this.shown) { x.dispose(); x.image.close?.(); this.kept.delete(k); } } return t?.isTexture ? t : null;
  }
  open(i) {
    if (this.kept.has(i)) return; this.kept.set(i, null); createImageBitmap(new Blob([this.list[i].data], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none' }).then(m => { if (this.gone) return m.close(); const t = new THREE.Texture(m); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; this.kept.set(i, t); }, () => this.kept.delete(i));
  }
  dispose() { this.gone = true; for (const t of this.kept.values()) if (t) { t.dispose(); t.image.close?.(); } this.kept.clear(); this.list = null; }
}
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
  show(char, skin) { this.hero?.dispose(); const h = (this.hero = this.cast.make(char)); h.skin = skin; h.mode = 'show'; h.detail(0); h.mesh.castShadow = true; this.front?.removeFromParent(); this.front = null; if (FRONT[char]) this.photo(char, h); h.p = { id: -1, char, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, alive: true, grounded: true, state: 'ground', weapons: [{ id: 'ar' }, null], cur: 0, lastShot: -9, reloadT: 0, healT: 0 }; }
  /** the photographs stand where the 3D person stands; of that one only the shadow is seen */
  photo(char, h) {
    const f = FRONT[char], k = f.tall / (f.feet - f.top); h.mesh.material = this.unseen ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const card = (this.cards ||= {})[char] ||= (() => {
      const flat = (g, order) => { const m = new THREE.Mesh(g, crisp(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }))); m.renderOrder = order; m.visible = false; return m; };
      const m = flat(new THREE.PlaneGeometry(f.w * k, f.h * k).translate((f.w / 2 - (f.left + f.right) / 2) * k, (f.feet - f.h / 2) * k, 0), 4), o = new THREE.Group(), side = flat(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), 3); o.add(m, side); Object.assign(o.userData, { m, side, views: new Views(char) });
      new THREE.TextureLoader().load(file(`humans/${char}_front.webp`), t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.material.map = t; m.material.needsUpdate = true; o.userData.ready = true; }); return o;
    })();
    card.scale.setScalar(BIG / f.tall); card.rotation.y = Math.atan2(this.camera.position.x, this.camera.position.z); h.root.scale.setScalar(BIG / f.tall); this.front = card; this.scene.add(card);
  }
  /** a finger turns the character; left alone, it comes back round */
  drag(dx) { this.turn += dx * 0.011; this.push = 2.5; }
  frame(dt, time) {
    if (!this.hero) return; if ((this.push -= dt) < 0) { this.turn = Math.atan2(Math.sin(this.turn), Math.cos(this.turn)); this.turn *= Math.exp(-dt * 3); } this.hero.p.yaw = Math.PI - 0.12 + this.turn; this.hero.update(this.hero.p, this.hero.p, dt, time); if (!this.front) return;
    const { m, side, views, ready } = this.front.userData, a = Math.atan2(Math.sin(this.turn), Math.cos(this.turn)); let see = facing(a);
    if (views.list) { const i = viewAt(a, views.list.length), t = views.get(i, this.turn < this.last ? -1 : 1); this.last = this.turn; if (t && t !== side.material.map) { const v = views.list[i]; if (!side.material.map) side.material.needsUpdate = true; side.material.map = views.shown = t; side.position.set(v.left, v.bottom, 0); side.scale.set(v.w, v.h, 1); } }
    side.visible = !!side.material.map && see < 1; if (!side.material.map) see = 1; m.visible = !!ready && see > 0; m.material.opacity = see;
  }
  dispose() { this.hero?.dispose(); this.hero = null; this.unseen?.dispose(); for (const c of Object.values(this.cards || {})) { const { m, side, views } = c.userData; c.removeFromParent(); views.dispose(); for (const o of [m, side]) { o.geometry.dispose(); if (o === m) o.material.map?.dispose(); o.material.dispose(); } } this.cards = this.unseen = this.front = null; }
}
