/** Face and hair in the match: photographs of the head from 72 sides (tools/people/headpack.py), standing exactly where the head of the 3D person is. That head itself then only throws the shadow. */
import * as THREE from 'three';
/** at: middle of the picture, seen from the bone of the head; w, h: its size in metres; cols, rows: the sheet */
export const HEADS = { neel: { at: [-0.0023, 0.0307, 0.0440], w: 0.4, h: 0.423, cols: 8, rows: 9 }, shuvro: { at: [0.0047, 0.0252, 0.0433], w: 0.4, h: 0.423, cols: 8, rows: 9 } };
/** photographs were taken level; from higher or lower than this (radians) the solid head is better */
const STEEP = 0.8, FRONT = 0.13, LIGHT = 0.86;
const M = new THREE.Matrix4(), E = new THREE.Vector3(), D = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), O = new THREE.Euler();
const sheets = new WeakMap(), sheet = map => sheets.get(map) || (sheets.set(map, material(map)), sheets.get(map));
function material(map) {
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(LIGHT), transparent: true, alphaTest: 0.08 });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tile;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = tile.xy + uv * tile.zw;'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.7);'); }; return m;
}
/** the person's own material, without the head */
const bare = new WeakMap();
export function headless(m, bone) {
  if (bare.has(m)) return bare.get(m); const c = m.clone(), was = m.onBeforeCompile, key = m.customProgramCacheKey(); c.onBeforeCompile = (s, r) => {
    was.call(m, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHead;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvHead = dot(skinWeight, vec4(1.) - step(vec4(.5), abs(skinIndex - vec4(${bone}.))));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHead;').replace('#include <map_fragment>', 'if (vHead > .6) discard;\n#include <map_fragment>');
  }; c.customProgramCacheKey = () => key + 'headless' + bone; bare.set(m, c); return c;
}
export class Head {
  constructor(who, map, body, bones) {
    this.h = HEADS[who]; this.body = body; this.bone = bones.Head; const i = body.skeleton.bones.indexOf(this.bone); this.rest = body.skeleton.boneInverses[i]; this.whole = body.material; this.none = body.material.isMeshStandardMaterial ? headless(body.material, i) : body.material;
    this.at = new THREE.Vector3().setFromMatrixPosition(M.copy(this.rest).invert()).add(E.fromArray(this.h.at)); const g = new THREE.PlaneGeometry(this.h.w, this.h.h); this.tile = new THREE.BufferAttribute(new Float32Array(16), 4); g.setAttribute('tile', this.tile);
    this.mesh = new THREE.Mesh(g, sheet(map)); this.mesh.frustumCulled = false; this.mesh.visible = false; this.view = -1;
  }
  hide() { this.mesh.visible = false; this.body.material = this.whole; return false; }
  /** put the right photograph in place for an eye standing there; false if the solid head is to be seen */
  place(eye) {
    M.multiplyMatrices(this.bone.matrixWorld, this.rest); C.copy(this.at).applyMatrix4(M); D.copy(E.copy(eye).applyMatrix4(M.clone().invert())).sub(this.at); const tilt = Math.atan2(D.y, Math.hypot(D.x, D.z)), a = Math.atan2(-D.x, D.z), { cols, rows } = this.h, n = cols * rows; if (Math.abs(tilt) > STEEP) return this.hide();
    const i = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n; if (i !== this.view) { this.view = i; for (let k = 0; k < 4; k++) this.tile.setXYZW(k, (i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, 1 / cols, 1 / rows); this.tile.needsUpdate = true; }
    const far = E.copy(eye).sub(C).length(), k = Math.min(FRONT, far * 0.5) / far; this.mesh.position.copy(C).addScaledVector(E, k); this.mesh.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(O.set(-tilt * 0.6, -a, 0, 'YXZ'))); this.mesh.scale.setScalar(1 - k);
    this.mesh.visible = true; this.body.material = this.none; return true;
  }
  dispose() { this.hide(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); }
}
