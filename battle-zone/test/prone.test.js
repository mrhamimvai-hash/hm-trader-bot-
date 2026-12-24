import test from 'node:test'; import assert from 'node:assert/strict';
import { createMatch, step, aimPoint, cameraOf, rayPerson, NO_INPUT } from '../src/sim/match.js'; import { WEAPONS } from '../src/sim/config.js';
const DT = 1 / 60;
function solo(o = {}) {
  const m = createMatch({ mode: 'test', seed: 3, bots: 1 }), [a, b] = m.players, y = m.world.height(0, 0), w = Object.create(m.world); b.idle = true;
  Object.assign(w, { height: () => y, groundAt: () => y, collide() {}, raycast: (ox, oy, oz, dx, dy, dz, max) => (dy < 0 && (oy - y) / -dy < max ? { t: (oy - y) / -dy, terrain: true } : { t: max }) }); m.world = w;
  Object.assign(a, { x: 0, y, z: 0, yaw: 0, pitch: 0, ...o }); Object.assign(b, { x: 0, y, z: -12, yaw: Math.PI }); return { m, a, b, y };
}
const run = (m, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += DT) ev.push(...step(m, DT, { ...NO_INPUT, ...inp })); return ev; };
test('lying down takes a moment, crawling is slow', () => {
  const { m, a } = solo(); run(m, 0.2, { prone: true, mz: 1 }); assert.ok(a.prone); assert.ok(a.lie > 0.1 && a.lie < 1); run(m, 0.6, { prone: true }); assert.equal(a.lie, 1);
  const z = a.z; run(m, 1, { prone: true, mz: 1 }); assert.ok(z - a.z > 0.5 && z - a.z < 1.5, `${z - a.z}`);
});
test('a jump gets up instead of jumping', () => { const { m, a, y } = solo(); run(m, 1, { prone: true }); const ev = run(m, 0.1, { prone: false, jump: true }); assert.equal(a.prone, false); assert.ok(!ev.some(e => e.t === 'hop')); assert.equal(a.y, y); run(m, 0.6); assert.equal(a.lie, 0); });
test('no gun is fired while going down or getting up', () => { const { m, a } = solo(); a.weapons = [{ id: 'ar', mag: 30, reserve: 60 }, null]; const ev = run(m, 0.3, { prone: true, fire: true }); assert.ok(!ev.some(e => e.t === 'shot')); assert.ok(run(m, 0.6, { prone: true, fire: true }).some(e => e.t === 'shot')); });
test('somebody lying down is missed by a shot at chest height and hit by an aimed one', () => {
  const { m, a, b, y } = solo(); b.prone = true; b.lie = 1; b.lay = b.yaw = 1.57; assert.equal(rayPerson(b, 0, y + 1.2, 0, { x: 0, y: 0, z: -1 }, 300), null);
  for (const part of ['chest', 'head']) { const v = aimPoint(m, a, b, part), c = cameraOf(m, a, v.yaw, v.pitch, true), h = rayPerson(b, c.x, c.y, c.z, c.f, 300); assert.ok(h, part); assert.equal(h.head, part === 'head'); }
});
test('the whole length of a lying body can be hit from the side', () => { const { b, y } = solo(); Object.assign(b, { prone: true, lie: 1, lay: 0, x: 0, z: 0 }); for (const z of [-0.45, -0.2, 0.1, 0.4, 0.7, 1]) assert.ok(rayPerson(b, -9, y + 0.2, z, { x: 1, y: 0, z: 0 }, 99), `${z}`); assert.equal(rayPerson(b, -9, y + 0.2, -1.2, { x: 1, y: 0, z: 0 }, 99), null); });
test('looking round while lying still leaves the body, crawling turns it', () => { const { m, a } = solo(); run(m, 1, { prone: true, yaw: 0 }); run(m, 0.5, { prone: true, yaw: 1 }); assert.ok(Math.abs(a.lay) < 0.01); run(m, 1, { prone: true, yaw: 1, mz: 1 }); assert.ok(Math.abs(a.lay - 1) < 0.05); });
test('nobody lies down in deep water, in the air or in a car', () => { const { m, a } = solo(); m.world.height = () => -2; run(m, 0.2, { prone: true }); assert.equal(a.prone, false); const s = solo(); run(s.m, 0.05, { jump: true }); run(s.m, 0.1, { prone: true }); assert.equal(s.a.prone, false); });
test('lying down steadies the gun', () => { const wide = prone => { const { m, a } = solo(); a.weapons = [{ id: 'smg', mag: 30, reserve: 60 }, null]; run(m, 1, { prone }); let w = 0; for (const e of run(m, 1, { prone, fire: true, yaw: 1.57, pitch: 0 })) if (e.t === 'shot') { const q = e.ends[0]; w = Math.max(w, Math.abs(q.z) / Math.hypot(q.x, q.z)); } return w; }; assert.ok(WEAPONS.smg); assert.ok(wide(true) < wide(false)); });
