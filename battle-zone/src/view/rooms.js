import * as THREE from 'three';
import { SIZE } from '../sim/rooms.js';
/** rooms.bin -> { name: geometry } (made by tools/rooms/bake.py) */
export function readRooms(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), out = {}, pad = x => Math.ceil(x / 4) * 4;
  for (const [name, p] of Object.entries(head)) {
    let at = 4 + n + p.at; const g = new THREE.BufferGeometry(), raw = new Int16Array(buf, at, p.n * 3), pos = new Float32Array(p.n * 3); for (let i = 0; i < pos.length; i++) pos[i] = (raw[i] / 32767) * p.scale; at += pad(p.n * 6);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, at, p.n * 3), 3, true)); at += pad(p.n * 3); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, at, p.n * 2), 2, true)); at += p.n * 4; g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at, p.i), 1)); g.computeBoundingSphere(); out[name] = g;
  }
  return out;
}

const BIG = new Set(['fan', 'press', 'cart', 'generator', 'drill']);
/** draws the furniture of the houses around the camera, one call for each kind of thing; the ceiling fans turn slowly */
export class Rooms {
  constructor(scene, world, kit, far = 34) {
    this.far = far; this.at = null; this.fans = []; const mat = new THREE.MeshStandardMaterial({ map: kit.map, normalMap: kit.normal, roughness: 0.72, metalness: 0.02 }), by = {}; for (const f of world.furniture || []) (by[f.item] ||= []).push(f);
    this.sets = Object.entries(by).map(([item, list]) => { const cap = Math.min(list.length, item === 'food' || item === 'books' || item === 'carton' ? 90 : 40), mesh = new THREE.InstancedMesh(kit.shapes[item], mat, cap); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.count = 0; mesh.name = 'room-' + item; scene.add(mesh); return { item, list, mesh, cap, near: [] }; });
    // soft shade under whatever stands on the floor
    const N = 64, px = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const e = v => Math.min(1, Math.min(v, N - 1 - v) / 13), a = e(i) * e(j); px[(j * N + i) * 4 + 3] = 150 * a * a * (3 - 2 * a); } const tex = new THREE.DataTexture(px, N, N); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 90); this.shade.frustumCulled = false; this.shade.count = 0; scene.add(this.shade); this.stand = (world.furniture || []).filter(f => f.obs || f.item === 'desk' || f.item === 'cart' || f.item === 'press');
  }
  update(eye, time) {
    const M = Rooms.M, Q = Rooms.Q, P = Rooms.P, S = Rooms.S, Y = Rooms.Y, T = Rooms.T; const put = (s, i, f, turn) => s.mesh.setMatrixAt(i, M.compose(P.set(f.x, f.y, f.z), Q.setFromAxisAngle(Y, f.rot + turn), S));
    if (!this.at || this.at.distanceToSquared(eye) > 2.5) { this.at = (this.at || new THREE.Vector3()).copy(eye); for (const s of this.sets) { s.near = s.list.map(f => [Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z), f]).filter(q => q[0] < this.far * (SIZE[s.item] || BIG.has(s.item) ? 1 : 0.42)).sort((a, b) => a[0] - b[0]).slice(0, s.cap).map(q => q[1]); s.mesh.count = s.near.length; s.mesh.visible = s.near.length > 0; if (s.item !== 'fan') { s.near.forEach((f, i) => put(s, i, f, 0)); s.mesh.instanceMatrix.needsUpdate = true; } }
      const near = this.stand.filter(f => Math.hypot(f.x - eye.x, f.z - eye.z) < this.far * 0.7).slice(0, 90); near.forEach((f, i) => { const s = SIZE[f.item] || (f.item === 'press' ? [0.7, 1, 2.1] : [1.25, 1, 0.74]); this.shade.setMatrixAt(i, M.compose(P.set(f.x, f.y + 0.012, f.z), Q.setFromAxisAngle(Y, f.rot), T.set(s[0] + 0.34, 1, s[2] + 0.34))); }); this.shade.count = near.length; this.shade.instanceMatrix.needsUpdate = true; }
    for (const s of this.sets) if (s.item === 'fan' && s.near.length) { s.near.forEach((f, i) => put(s, i, f, time * 5)); s.mesh.instanceMatrix.needsUpdate = true; }
  }
}
Rooms.T = new THREE.Vector3(); Rooms.M = new THREE.Matrix4(); Rooms.Q = new THREE.Quaternion(); Rooms.P = new THREE.Vector3(); Rooms.S = new THREE.Vector3(1, 1, 1); Rooms.Y = new THREE.Vector3(0, 1, 0);
