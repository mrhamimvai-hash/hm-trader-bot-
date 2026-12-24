# waist.py <in.bin> <out.bin>: Neel's body was guessed from a front picture and came out hollow at the small of the back and thin between jacket and belt.
# Fills the back to a nearly straight line and widens the waist a little; the front, the arms and everything else stay
import sys, json, struct, numpy as np
b = bytearray(open(sys.argv[1], 'rb').read()); n = struct.unpack_from('<I', b, 4)[0]; meta = json.loads(b[8:8 + n].decode()); at = 8 + n; T = {'u2': '<u2', 'i1': 'i1', 'u1': 'u1'}
A = {k: np.frombuffer(b, T[t], c, at + o).copy() for k, t, o, c in meta['arrays']}; O = {k: at + o for k, t, o, c in meta['arrays']}; lo, hi = np.array(meta['lo'][:3]), np.array(meta['hi'][:3])
P = lo + A['position'].reshape(-1, 3) / 65535 * (hi - lo); N = A['normal'].reshape(-1, 3) / 127.; names = [q[0] for q in meta['bones']]; arm = np.array([any(w in q for w in ('Arm', 'Wrist', 'Index', 'Middle', 'Ring', 'Pinky', 'Thumb')) for q in names])
w = A['skinWeight'].reshape(-1, 4) / A['skinWeight'].reshape(-1, 4).sum(1, keepdims=True); body = np.clip(1 - 2.5 * (arm[A['skinIndex'].reshape(-1, 4)] * w).sum(1), 0, 1); mid = [q[2][0] for q in meta['bones'] if q[0] == 'Torso'][0]
Y = [.96, 1.01, 1.05, 1.10, 1.15, 1.20, 1.25, 1.30, 1.36]; sm = lambda y, v: sum(np.interp(y + d, Y, v) for d in (-.02, -.01, 0, .01, .02)) / 5
def move(P):
    x, y, z = P.T; push = sm(y, [0, .004, .022, .052, .046, .040, .029, .012, 0]); wide = sm(y, [0, .02, .06, .085, .045, .02, .01, 0, 0]); rear = sm(y, [-.12, -.12, -.10, -.066, -.079, -.09, -.107, -.128, -.15]); t = np.clip((.06 - z) / (.06 - rear), 0, 1); t = t * t * (3 - 2 * t)
    return np.stack([x + (x - mid) * wide * body, y, z - push * t * body], 1)
Q = move(P); e = 1e-3; J = np.stack([(move(P + d) - move(P - d)) / (2 * e) for d in np.eye(3) * e], 2); M = np.linalg.inv(J).transpose(0, 2, 1) @ N[..., None]; M = M[..., 0]; M /= np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-6)
assert (Q >= lo - 1e-6).all() and (Q <= hi + 1e-6).all()
for k, v in (('position', np.round((Q - lo) / (hi - lo) * 65535)), ('normal', np.round(M * 127))): v = np.ascontiguousarray(v.astype(T[[q[1] for q in meta['arrays'] if q[0] == k][0]])).tobytes(); b[O[k]:O[k] + len(v)] = v
open(sys.argv[2], 'wb').write(b); print('moved', int((np.linalg.norm(Q - P, axis=1) > .002).sum()), 'most', np.linalg.norm(Q - P, axis=1).max())
