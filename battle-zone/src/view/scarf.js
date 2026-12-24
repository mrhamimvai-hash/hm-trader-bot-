// A gamcha round the neck: a loop that rides on the chest and a long end that hangs, swings and flies behind a runner.
import * as THREE from 'three';
const COLS = 4, ROWS = 11, LEN = 0.072, WIDE = 0.30, V = () => new THREE.Vector3(), A = V(), B = V(), C = V(), D = V(), S = V(), U = V(), H = V(), WIND = new THREE.Vector3(0.9, 0, 0.5);
let skin; function cloth() {
  if (skin) return skin; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#a3161c'; x.fillRect(0, 0, 128, 128); // red with white and dark checks, woven
  for (let i = 0; i < 4; i++) for (const [o, w, k] of [[4, 5, 'rgba(240,232,215,.55)'], [14, 2, 'rgba(240,232,215,.5)'], [22, 3, 'rgba(20,10,14,.5)']]) { x.fillStyle = k; x.fillRect(i * 32 + o, 0, w, 128); x.fillRect(0, i * 32 + o, 128, w); } x.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < 128; i += 2) x.fillRect(0, i, 128, 1);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (skin = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }));
}
function strip(cols, rows, ru, rv) { const g = new THREE.BufferGeometry(), uv = [], ix = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) uv.push((c / (cols - 1)) * ru, (r / (rows - 1)) * rv); for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const i = r * cols + c; ix.push(i, i + 1, i + cols, i + 1, i + cols + 1, i + cols); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cols * rows * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; }
export class Scarf {
  constructor(scene) { this.p = Array.from({ length: COLS * ROWS }, V); this.o = Array.from({ length: COLS * ROWS }, V); this.tail = new THREE.Mesh(strip(COLS, ROWS, 1, 2.6), cloth()); this.loop = new THREE.Mesh(strip(25, 7, 4, 1), cloth()); for (const m of [this.tail, this.loop]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); } this.t = 0; }
  dispose() { for (const m of [this.tail, this.loop]) { m.removeFromParent(); m.geometry.dispose(); } }
  update(actor, on, dt, who) {
    this.tail.visible = this.loop.visible = on; if (!on) { this.live = false; return; } const b = actor.bones; this.t += dt;
    S.setFromMatrixPosition(b.UpperArmR.matrixWorld).sub(A.setFromMatrixPosition(b.UpperArmL.matrixWorld)).normalize(); U.setFromMatrixPosition(b.Head.matrixWorld).sub(A.setFromMatrixPosition(b.Chest.matrixWorld)).normalize(); D.crossVectors(S, U).normalize(); U.crossVectors(D, S).normalize(); C.setFromMatrixPosition(b.Neck.matrixWorld); // S right, U up, D backwards
    const L = this.loop.geometry.attributes.position; for (let r = 0; r < 7; r++) for (let c = 0; c < 25; c++) { const a = (c / 24) * Math.PI * 2, v = (r / 6) * 2 - 1, bulge = Math.sqrt(Math.max(0, 1 - v * v * 0.9)), front = Math.max(0, -Math.cos(a)), wave = Math.sin(a * 5 + v * 2.2) * 0.007 + Math.sin(a * 9 + 1) * 0.004, k = 0.083 + bulge * 0.032 + front * 0.018 + wave - v * 0.022; A.copy(C).addScaledVector(S, Math.sin(a) * k * 1.12).addScaledVector(D, Math.cos(a) * k * 1.05 - 0.012).addScaledVector(U, 0.012 + v * 0.052 - front * (0.055 + (1 - v) * 0.03) + wave); L.setXYZ(r * 25 + c, A.x, A.y, A.z); } L.needsUpdate = true; this.loop.geometry.computeVertexNormals();
    const pin = i => H.copy(C).addScaledVector(D, 0.105).addScaledVector(U, 0.0).addScaledVector(S, -0.10 + (i / (COLS - 1)) * WIDE * 0.55);
    if (!this.live || pin(0).distanceTo(this.p[0]) > 2) { for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const q = this.p[r * COLS + c]; q.copy(pin(c)).addScaledVector(D, 0.04 + r * 0.01).y -= r * LEN; this.o[r * COLS + c].copy(q); } this.live = true; }
    const n = Math.max(1, Math.min(6, Math.round(dt * 120))), h = Math.min(dt, 0.05) / n, vx = who.vx || 0, vz = who.vz || 0;
    for (let s = 0; s < n; s++) {
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) { // weight, and the air that streams past
        const i = r * COLS + c, q = this.p[i], o = this.o[i], gust = 0.6 + 0.4 * Math.sin(this.t * 2.1 + r * 0.5), fl = Math.sin(this.t * 13 - r * 0.9 + c * 0.7); A.subVectors(q, o); B.set(WIND.x * gust, 0.25 * fl, WIND.z * gust).multiplyScalar(1); const speed = Math.hypot(vx, vz); B.y += speed * 0.02 + fl * speed * 0.12; B.addScaledVector(S, fl * speed * 0.16); const drag = 3.4; // relative to the ground the cloth's own speed is A / h
        o.copy(q); q.x += A.x + (B.x - A.x / h) * drag * h * h; q.y += A.y + ((B.y - A.y / h) * drag - 9.8) * h * h; q.z += A.z + (B.z - A.z / h) * drag * h * h; }
      for (let k = 0; k < 7; k++) {
        for (let c = 0; c < COLS; c++) this.p[c].copy(pin(c));
        const tie = (i, j, len) => { A.subVectors(this.p[j], this.p[i]); const l = A.length() || 1e-6, w = i < COLS ? 1 : 0.5; A.multiplyScalar((l - len) / l); if (i >= COLS) this.p[i].addScaledVector(A, 0.5); this.p[j].addScaledVector(A, -w); };
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * COLS + c, w = (WIDE / (COLS - 1)) * (0.55 + 0.45 * Math.min(1, r / 5)); if (r < ROWS - 1) tie(i, i + COLS, LEN); if (r && c < COLS - 1) tie(i, i + 1, w); if (r < ROWS - 2) { A.subVectors(this.p[i + 2 * COLS], this.p[i]); if (A.length() < LEN * 1.5) tie(i, i + 2 * COLS, LEN * 1.5); } }
      }
      if (s === n - 1) { actor.shape.pose(); for (let i = COLS; i < this.p.length; i++) { actor.shape.push(this.p[i], 0.03, A, D); if (A.lengthSq() > 0) { this.p[i].addScaledVector(A, 1); this.o[i].addScaledVector(A, 0.9); } } }
    }
    const P = this.tail.geometry.attributes.position; this.p.forEach((q, i) => P.setXYZ(i, q.x, q.y, q.z)); P.needsUpdate = true; this.tail.geometry.computeVertexNormals();
  }
}
