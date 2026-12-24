# legs.py <name> <in.bin> <out.bin> [<in_front.webp> <out_front.webp>]: the legs came out thin for the body, most of all from the side and at the ankle.
# Every slice of a leg grows round its own middle; hips, trunk and arms stay. The lobby photograph gets the same width, so nothing jumps when he turns
import sys, json, struct, numpy as np
TARGET = {  # height: wanted width and depth of the leg in metres
    'neel': [(0, .182, .285), (.05, .180, .285), (.10, .146, .25), (.15, .132, .172), (.20, .126, .146), (.30, .150, .160), (.40, .158, .168), (.50, .164, .180), (.60, .172, .190), (.70, .186, .200)],
    'shuvro': [(0, .122, .285), (.05, .122, .285), (.10, .114, .20), (.15, .118, .152), (.20, .122, .150), (.30, .134, .164), (.40, .144, .174), (.50, .154, .180), (.60, .164, .188), (.66, .170, .194)]}
FADE = {'neel': (.70, .87), 'shuvro': (.62, .72)}; T = {'u2': '<u2', 'i1': 'i1', 'u1': 'u1'}
who, src, dst = sys.argv[1:4]; b = open(src, 'rb').read(); n = struct.unpack_from('<I', b, 4)[0]; meta = json.loads(b[8:8 + n].decode()); body = bytearray(b[8 + n:])
A = {k: np.frombuffer(body, T[t], c, o).copy() for k, t, o, c in meta['arrays']}; lo, hi = np.array(meta['lo'][:3]), np.array(meta['hi'][:3]); P = lo + A['position'].reshape(-1, 3) / 65535 * (hi - lo); N = A['normal'].reshape(-1, 3) / 127.
names = [q[0] for q in meta['bones']]; W = A['skinWeight'].reshape(-1, 4) / A['skinWeight'].reshape(-1, 4).sum(1, keepdims=True); I = A['skinIndex'].reshape(-1, 4)
leg = {s: (np.array([q.endswith(s) and any(w in q for w in ('Leg', 'Foot', 'PT')) for q in names])[I] * W).sum(1) for s in 'LR'}; tgt = np.array(TARGET[who]); f0, f1 = FADE[who]
Y = np.arange(0, f1 + .03, .02); L = {}
for s in 'LR':
    r = []
    for y in Y:  # middle and size of each slice, from what belongs to the leg
        q = P[(leg[s] > .6) & (abs(P[:, 1] - y) < .016)]; y1 = min(y, f0); q = q if y <= f0 else P[(leg[s] > .6) & (abs(P[:, 1] - f0) < .016)]; a, c = q.min(0), q.max(0); r.append([(a[0] + c[0]) / 2, (a[2] + c[2]) / 2, np.interp(y1, tgt[:, 0], tgt[:, 1]) / (c[0] - a[0]), np.interp(y1, tgt[:, 0], tgt[:, 2]) / (c[2] - a[2])])
    r = np.array(r); r[:, 2:] = np.clip(r[:, 2:], 1, 1.55); k = np.array([.25, .5, .25]); r = np.stack([np.convolve(np.pad(c, 1, 'edge'), k, 'valid') for c in r.T], 1); fade = np.clip((f1 - Y) / (f1 - f0), 0, 1); fade = fade * fade * (3 - 2 * fade); r[:, 2:] = 1 + (r[:, 2:] - 1) * fade[:, None]; L[s] = r; print(s, r[::4].round(2).tolist())
def move(P):
    Q = P.copy()
    for s in 'LR': cx, cz, sx, sz = (np.interp(P[:, 1], Y, L[s][:, i]) for i in range(4)); m = np.clip(leg[s] * 1.6 - .1, 0, 1); Q[:, 0] += (P[:, 0] - cx) * (sx - 1) * m; Q[:, 2] += (P[:, 2] - cz) * (sz - 1) * m
    return Q
Q = move(P); e = 1e-3; J = np.stack([(move(P + d) - move(P - d)) / (2 * e) for d in np.eye(3) * e], 2); M = (np.linalg.inv(J).transpose(0, 2, 1) @ N[..., None])[..., 0]; M /= np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-6); lo, hi = np.minimum(lo, Q.min(0)), np.maximum(hi, Q.max(0))
for k, v in (('position', np.round((Q - lo) / (hi - lo) * 65535)), ('normal', np.round(M * 127))): t, o = next((q[1], q[2]) for q in meta['arrays'] if q[0] == k); v = np.ascontiguousarray(v.astype(T[t])).tobytes(); body[o:o + len(v)] = v
meta['lo'][:3], meta['hi'][:3] = lo.tolist(), hi.tolist(); h = json.dumps(meta, ensure_ascii=False, separators=(',', ':')).encode(); h += b' ' * (-(len(h)) % 4); open(dst, 'wb').write(b[:4] + struct.pack('<I', len(h)) + h + body)
if len(sys.argv) > 5:
    import cv2
    a = cv2.imread(sys.argv[4], -1); F = {'neel': (18, 1999, 1.83), 'shuvro': (32, 1976, 1.855)}[who]; px = (F[1] - F[0]) / F[2]; H, Wd = a.shape[:2]; al = a[..., 3] > 128; X = np.tile(np.arange(Wd, dtype=np.float32), (H, 1)); R = np.tile(np.arange(H, dtype=np.float32)[:, None], (1, Wd)); mid = {}
    for y in range(int(F[1] - f1 * px), H):
        u = max(0, (F[1] - y) / px); yy = int(F[1] - min(u, f0) * px); r = al[min(yy, F[1] - 6)].astype(int); d = np.diff(np.r_[0, r, 0]); runs = [(p, q) for p, q in zip(np.where(d == 1)[0], np.where(d == -1)[0]) if q - p > .05 * px and abs((p + q) / 2 - Wd / 2) < .33 * px]
        if len(runs) != 2: mid_y = mid.get(y - 1)
        else: mid_y = [(p + q) / 2 for p, q in runs]
        mid[y] = mid_y
        if not mid_y: continue
        x = X[y].copy(); c = sum(mid_y) / 2
        for i, s in ((0, 'R'), (1, 'L')):  # his right leg is on the left of the picture
            k = np.interp(u, Y, L[s][:, 2]); side = x < c if i == 0 else x >= c; g = mid_y[i]; reach = .13 * px; z = x - g; back = np.where(abs(z) <= reach * k, z / k, z - np.sign(z) * reach * (k - 1)); near = np.clip(1 - (abs(z) - .22 * px) / (.05 * px), 0, 1); X[y] = np.where(side, x + (g + back - x) * near, X[y])
    pre = a.astype(np.float32); pre[..., :3] *= pre[..., 3:] / 255; o = cv2.remap(pre, X, R, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT); o = np.clip(o, 0, 255); o[..., :3] = np.clip(o[..., :3] * 255 / np.maximum(o[..., 3:], 1), 0, 255); keep = int(F[1] - f1 * px) - 2; o[:keep] = a[:keep]; cv2.imwrite(sys.argv[5], o.round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
