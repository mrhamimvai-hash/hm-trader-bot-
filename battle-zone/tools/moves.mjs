// Turns recordings of real people (tools/src/mocap, CMU, free for any use) into clips for our skeleton: loops for each way of going, and jumps.
import fs from 'node:fs'; import zlib from 'node:zlib'; import * as THREE from 'three';
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), v3 = a => new THREE.Vector3(...a);
function read(file) {
  const t = zlib.gunzipSync(fs.readFileSync(file)).toString().split(/\r?\n/), J = [], st = []; let i = 0, end = false;
  for (; !t[i].startsWith('MOTION'); i++) { const w = t[i].trim().split(/\s+/), j = J.at(-1); if (w[0] === 'ROOT' || w[0] === 'JOINT') { J.push({ n: w[1], p: st.at(-1), o: null, ch: [] }); end = false; } else if (w[0] === 'End') end = true; else if (w[0] === '{') st.push(end ? null : J.at(-1).n); else if (w[0] === '}') { st.pop(); end = false; } else if (w[0] === 'OFFSET' && !end) j.o = w.slice(1).map(Number); else if (w[0] === 'CHANNELS') j.ch = w.slice(2); }
  const n = +t[i + 1].split(':')[1]; return { J, F: t.slice(i + 3, i + 3 + n).map(l => l.trim().split(/\s+/).map(Number)) };
}
function pose(J, row) {
  const P = {}, Q = {}, q = new THREE.Quaternion(); let k = 0;
  for (const j of J) { const p = v3(j.o), r = new THREE.Quaternion(); for (const c of j.ch) { const x = row[k++]; if (c.endsWith('position')) p[c[0].toLowerCase()] = x; else r.multiply(q.setFromAxisAngle({ X, Y, Z }[c[0]], (x * Math.PI) / 180)); } if (j.p) { p.applyQuaternion(Q[j.p]).add(P[j.p]); r.premultiply(Q[j.p]); } P[j.n] = p; Q[j.n] = r; }
  return { P, Q };
}
const FROM = { Body: 'Hips', Hips: 'Hips', Abdomen: 'LowerBack', Torso: 'Spine', Chest: 'Spine1', Neck: 'Neck1', Head: 'Head' };
for (const [s, S] of [['L', 'Left'], ['R', 'Right']]) Object.assign(FROM, { ['Shoulder' + s]: S + 'Shoulder', ['UpperArm' + s]: S + 'Arm', ['LowerArm' + s]: S + 'ForeArm', ['Wrist' + s]: S + 'Hand', ['UpperLeg' + s]: S + 'UpLeg', ['LowerLeg' + s]: S + 'Leg', ['Foot' + s]: S + 'Foot', ['PT' + s]: S + 'ToeBase' });
const NEXT = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' };
/** name, recording, what to cut out: a loop of `cycle` seconds between two frames, or a flight between two frames */
const LIST = [
  { name: 'Walk', take: '35_01', cycle: [0.85, 1.35] }, { name: 'Jog', take: '35_17', cycle: [0.6, 0.95] }, { name: 'Run', take: '16_45', cycle: [0.55, 0.85] }, { name: 'Sprint', take: '127_07', cycle: [0.62, 0.8], from: 40 },
  { name: 'WalkBack', take: '113_01', cycle: [0.9, 1.6], from: 150, to: 640 }, { name: 'JogBack', take: '35_17', cycle: [0.6, 0.95], reverse: true },
  { name: 'Leap', take: '49_04', flight: [152, 219] }, { name: 'Jump', take: '16_05', flight: [122, 192] },
];
/** returns clips { name, duration, stride, rows } with rows of [body x y z, then a quaternion for every bone] */
export function moves(dir, { names, parent, bind, across, hip, fingers }) {
  const N = 32, basis = (d, side) => { const y = d.clone().normalize(), z = side.clone().cross(y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); };
  return LIST.map(c => {
    const { J, F } = read(`${dir}/${c.take}.bvh.gz`), T = pose(J, F[0]), leg = T.P.LeftUpLeg.distanceTo(T.P.LeftLeg) + T.P.LeftLeg.distanceTo(T.P.LeftFoot), rest = {};
    names.forEach((n, i) => { // our bone, turned to stand like the person at the start of the recording
      const f = FROM[n]; if (!f) return; const r = bind[i], q = new THREE.Quaternion(...r.q), m = f.match(/^(Left|Right)(Arm|ForeArm|UpLeg|Leg)$/);
      if (m) q.premultiply(new THREE.Quaternion().setFromUnitVectors(v3(r.d), T.P[m[1] + NEXT[m[2]]].clone().sub(T.P[f]).normalize())); else if (/^Wrist/.test(n)) q.premultiply(basis(T.P[f].clone().sub(T.P[f.replace('Hand', 'ForeArm')]).normalize(), Z).multiply(basis(v3(r.d), v3(across[n.at(-1)])).invert()));
      rest[n] = q.premultiply(T.Q[f].clone().invert());
    });
    const from = c.from || 1, to = Math.min(c.to || F.length - 1, F.length - 1), S = []; for (let f = from; f <= to; f++) S.push(pose(J, F[f])); if (c.reverse) S.reverse();
    let a = 0, b = 0;
    if (c.flight) { a = c.flight[0] - from; b = c.flight[1] - from; }
    else { const joints = ['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftHand', 'RightHand', 'Head'], rel = S.map(s => joints.flatMap(j => s.P[j].clone().sub(s.P.Hips).toArray())), off = (i, k) => rel[i].reduce((q, x, j) => q + (x - rel[k][j]) ** 2, 0); let best = 1e9;
      for (let T = Math.round(c.cycle[0] * 120); T <= c.cycle[1] * 120; T++) for (let i = 2; i + T + 2 < S.length; i++) { const e = off(i, i + T) + off(i - 2, i + T - 2) * 0.5 + off(i + 2, i + T + 2) * 0.5; if (e < best) { best = e; a = i; b = i + T; } } console.log(c.name, 'cycle', ((b - a) / 120).toFixed(2), 's, seam', (Math.sqrt(best / 18) * 0.056444 * 100).toFixed(1), 'cm'); }
    // everything goes towards +z
    const go = S[b].P.Hips.clone().sub(S[a].P.Hips), back = c.reverse || /Back/.test(c.name), H = new THREE.Quaternion().setFromAxisAngle(Y, -Math.atan2(go.x, go.z) + (back ? Math.PI : 0)), dist = Math.hypot(go.x, go.z) / leg;
    const at = x => { const i = Math.min(S.length - 2, Math.floor(x)), t = x - i, W = {}; for (const n of names) if (FROM[n]) W[n] = S[i].Q[FROM[n]].clone().slerp(S[i + 1].Q[FROM[n]], t).multiply(rest[n]).premultiply(H); return { W, p: S[i].P.Hips.clone().lerp(S[i + 1].P.Hips, t).sub(S[a].P.Hips).applyQuaternion(H).divideScalar(leg), y: (S[i].P.Hips.y + (S[i + 1].P.Hips.y - S[i].P.Hips.y) * t - T.P.Hips.y) / leg, d: S[i].P.LeftFoot.clone().sub(S[i].P.RightFoot).applyQuaternion(H).z }; };
    const K = []; for (let f = 0; f <= N; f++) K.push(at(a + ((b - a) * f) / N));
    const travel = back ? -dist : dist, mean = K.reduce((q, k, f) => q + k.p.z - (travel * f) / N, 0) / (N + 1), I = new THREE.Quaternion(), dy = K[N].y - K[0].y, side = K.reduce((q, k) => q + k.p.x, 0) / (N + 1), seam = {};
    if (!c.flight) for (const n in K[0].W) seam[n] = K[0].W[n].clone().multiply(K[N].W[n].clone().invert());
    const out = K.map((k, f) => { const t = f / N, W = {}; for (const n in k.W) W[n] = c.flight ? k.W[n] : I.clone().slerp(seam[n], t).multiply(k.W[n]); return { W, d: k.d, p: c.flight ? [0, K[0].y + dy * t, 0] : [k.p.x - side, k.y - dy * t, k.p.z - travel * t - mean] }; });
    let rows = out; if (!c.flight) { let s = 0; for (let f = 0; f < N; f++) if (out[f].d > out[s].d) s = f; rows = Array.from({ length: N + 1 }, (_, f) => out[(f + s) % N]); } // every loop starts with the left foot in front
    return { name: c.name, duration: (b - a) / 120, stride: c.flight ? 0 : +travel.toFixed(4), rows: rows.map(r => [...r.p.map(x => x * hip), ...names.flatMap((n, i) => { const w = r.W[n], up = parent[n] && r.W[parent[n]]; return (w ? (up ? up.clone().invert().multiply(w) : w) : fingers[i]).toArray(); })]) };
  });
}
