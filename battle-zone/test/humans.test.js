import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as THREE from 'three';
import { readHuman, readRig, makeHuman, makeClips } from '../src/view/humans.js'; import { CHARS } from '../src/sim/config.js';
const bin = n => { const b = fs.readFileSync(new URL(`../public/humans/${n}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const rig = readRig(bin('rig')), P = (b, n) => new THREE.Vector3().setFromMatrixPosition(b[n].matrixWorld);
for (const id of Object.keys(CHARS)) {
  test(`${id}: has a portrait for the menus`, () => assert.ok(fs.statSync(new URL(`../public/ui/${id}.webp`, import.meta.url)).size > 2000));
  const h = readHuman(bin(id));
  test(`${id}: a person of real size with lighter versions for far away`, () => {
    const g = h.lods[0]; g.computeBoundingBox(); const b = g.boundingBox; assert.ok(b.max.y > 1.68 && b.max.y < 2.02, `height ${b.max.y}`); assert.ok(Math.abs(b.min.y) < 0.01);
    const t = h.lods.map(l => l.index.count / 3); assert.ok(t[0] < 45000 && t[1] < t[0] / 3 && t[2] < 4000, t.join()); for (let i = 0; i < g.attributes.skinWeight.array.length; i += 4) assert.equal(g.attributes.skinWeight.array.slice(i, i + 4).reduce((a, c) => a + c), 255);
  });
  test(`${id}: every clip keeps a human pose`, () => {
    const o = makeHuman(h, rig, new THREE.MeshBasicMaterial()), clips = makeClips(h, rig); assert.equal(clips.length, 13);
    for (const c of clips) {
      if (/Death|Leap|Jump/.test(c.name)) continue; const m = new THREE.AnimationMixer(o.root); m.clipAction(c).play(); let low = 9;
      for (let i = 0; i < 12; i++) { m.setTime((c.duration * i) / 12); o.root.updateMatrixWorld(true); const head = P(o.bones, 'Head').y, hip = P(o.bones, 'Body').y; assert.ok(head > hip + 0.35, `${c.name} head ${head} hip ${hip}`); low = Math.min(low, P(o.bones, 'FootL').y, P(o.bones, 'FootR').y); }
      assert.ok(low > 0.03 && low < 0.2, `${c.name} lowest ankle ${low}`); m.stopAllAction();
    }
  });
}
test('the lobby shows a real photograph from every side', async () => {
  const { FRONT, facing, readTurn, viewAt } = await import('../src/view/stage.js'); assert.equal(facing(0), 1); assert.equal(facing(0.06), 0); assert.equal(facing(-3), 0); assert.ok(facing(0.024) > 0.2 && facing(0.024) < 0.8);
  assert.equal(viewAt(0, 72), 0); assert.equal(viewAt(Math.PI / 2, 72), 18); assert.equal(viewAt(-Math.PI / 2, 72), 54); assert.equal(viewAt(-0.01, 72), 0); assert.equal(viewAt(Math.PI * 7, 72), 36);
  for (const id of Object.keys(CHARS)) assert.equal(!!CHARS[id].photo, !!FRONT[id], id);
  for (const [id, f] of Object.entries(FRONT)) {
    const b = fs.readFileSync(new URL(`../public/humans/${id}_front.webp`, import.meta.url)), at = b.indexOf('VP8X'); assert.ok(at > 0, id); assert.equal(b.readUIntLE(at + 12, 3) + 1, f.w); assert.equal(b.readUIntLE(at + 15, 3) + 1, f.h);
    const v = readTurn(bin(`${id}_turn`)); assert.equal(v.length, 72); for (const [i, w] of v.entries()) { assert.equal(String.fromCharCode(...w.data.subarray(8, 12)), 'WEBP'); assert.ok(w.left < 0 && w.left + w.w > 0 && Math.abs(w.bottom) < 0.09 && Math.abs(w.bottom + w.h - f.tall) < 0.05, `${id} ${i} ${w.left} ${w.bottom} ${w.h}`); }
  }
});
