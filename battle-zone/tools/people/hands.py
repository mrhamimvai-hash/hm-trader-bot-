"""Real hands: every finger on its own, on the bones the person already has. The body is MakeHuman (CC0), the same data as tools/humans.py.
python hands.py <name> <old rudra.bin> <folder of ara3d-data/assets> <dir with <name>.bin/.webp/_n.webp> <dir to write to>
The sheet of colours grows by a strip at the bottom (2048 x 2560). Run it once, last of all, on a person that still has the hands of the solid."""
import sys, os, json, struct, types, numpy as np, cv2, trimesh, xatlas, fast_simplification as fs
from scipy.spatial import cKDTree
from trimesh.ray.ray_pyembree import RayMeshIntersector as Ray
name, rud, data, src, out = sys.argv[1:6]; HERE = os.path.dirname(os.path.abspath(__file__)); GLOVE = name == 'shuvro'; TS, ST = 2048, 512
CUT = dict(neel=.020, shuvro=-.022)[name]; GROW = dict(neel=1., shuvro=1.1)[name]; THICK = dict(neel=.0, shuvro=.0016)[name] # where the band or the cuff ends below the wrist; larger hands; thickness of the glove (metres)
GLOSS = .36
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def human(p):
    b = open(p, 'rb').read(); k = struct.unpack_from('<I', b, 4)[0]; M = json.loads(b[8:8 + k]); A = {a[0]: np.frombuffer(b, dict(u2='<u2', i1='i1', u1='u1')[a[1]], a[3], 8 + k + a[2]) for a in M['arrays']}; lo, hi = map(np.array, (M['lo'], M['hi'])); return M, A, lo + A['position'].reshape(-1, 3) / 65535 * (hi - lo)
M, A, V = human(f'{src}/{name}.bin'); M0, _, _ = human(rud); BN = [x[0] for x in M['bones']]; H, E = ({x[0]: np.array(x[i], float) for x in M['bones']} for i in (2, 3)); H0, E0 = ({x[0]: np.array(x[i], float) for x in M0['bones']} for i in (2, 3)); FG = ['Index', 'Middle', 'Ring', 'Pinky']
own = lambda s: ['Wrist' + s] + [f + n + s for f in FG for n in '1234'] + ['Thumb' + n + s for n in '123']
for s in 'LR':
    c = H['Wrist' + s].copy()
    for n in own(s): H[n] = c + (H[n] - c) * GROW; E[n] = c + (E[n] - c) * GROW
av = sys.argv; sys.argv = ['humans.py', data]; hm = types.ModuleType('hm'); hm.__file__ = HERE + '/../humans.py'; code = open(hm.__file__).read(); exec(compile(code[:code.index('if __name__')], 'humans.py', 'exec'), hm.__dict__); sys.argv = av
o = hm.PEOPLE['rudra']; h = hm.Human(o['gender'], o['race'], o['muscle'], o['weight'], o['height'], o['morphs']); B = (h.v - [0, h.floor, 0]) * h.k; NM = hm.NAMES; quad, quv, UV = h.faces(); ok = (quad < 13380).all(1); quad, quv = quad[ok], quv[ok]
def kab(a, b): ca, cb = a.mean(0), b.mean(0); U, s, Vt = np.linalg.svd((b - cb).T @ (a - ca)); D = np.diag([1, 1, np.linalg.det(U @ Vt)]); R = U @ D @ Vt; k = (s * np.diag(D)).sum() / ((a - ca) ** 2).sum(); return R * k, cb - R * k @ ca
def pose(s): # each bone of the hand moved onto his; the skin follows
    X = {}; k = ['Wrist' + s] + [f + n + s for f in FG for n in '12'] + ['Thumb1' + s]; R, t = kab(np.array([H0[n] for n in k]), np.array([H[n] for n in k])); sc = np.cbrt(np.linalg.det(R)); X['Wrist' + s] = X['LowerArm' + s] = (R, t); ac = unit(H0['Index2' + s] - H0['Pinky2' + s])
    for b in own(s)[1:]:
        d0, d1 = unit(E0[b] - H0[b]), unit(E[b] - H[b]); c0 = ac if b[0] != 'T' else unit(np.cross(ac, E0['Thumb1' + s] - H0['Thumb1' + s])); c1 = unit(R @ c0); fr = lambda d, c: np.stack([d, unit(c - d * (c @ d)), np.cross(d, unit(c - d * (c @ d)))], 1); Q = fr(d1, c1) @ fr(d0, c0).T * sc; X[b] = (Q, H[b] - Q @ H0[b])
    ids = [NM.index(b) for b in X]; w = h.w[:, ids]; w = w / np.maximum(w.sum(1, keepdims=True), 1e-9); W = sum(w[:, [i]] * (B @ X[b][0].T + X[b][1]) for i, b in enumerate(X)); q = (B - H0['Wrist' + s]) @ unit(H0['Middle2' + s] - H0['Wrist' + s]); sel = (q > dict(neel=-.004, shuvro=-.055)[name]) & (np.linalg.norm(B - H0['Middle1' + s], axis=1) < .25) & (B[:, 0] * (1 if s == 'L' else -1) > .3); ax = unit(H['Middle2' + s] - H['Wrist' + s]); d = (W - H['Wrist' + s]) @ ax; k = 1 - .3 * np.clip((CUT + .006 - d) / .02, 0, 1); c = H['Wrist' + s] + ax * d[:, None]; mid = np.median((W - c)[sel & (np.abs(d - CUT) < .012)], 0); W = c + mid + (W - c - mid) * k[:, None]; f = sel[quad].all(1); return W, w, X, quad[f], quv[f]
# ------------------------------------------------ meshes: three levels per hand
parts = [] # per level and hand: points, normals, triangles, weights on BN, uv on the skin photograph (level 0)
fine = {}
for s in 'LR':
    W, w, X, q, qu = pose(s); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); Tu = np.concatenate([qu[:, [0, 1, 2]], qu[:, [0, 2, 3]]]); good = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); T, Tu = T[good], Tu[good]; ids, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3); P = W[ids]; n = np.asarray(trimesh.Trimesh(P, T, process=False).vertex_normals); w8 = np.zeros((len(P), len(BN)))
    for i, b in enumerate(X): w8[:, BN.index(b)] += w[ids][:, i]
    if GLOVE: # leather rounds off what is sharp in skin
        e = trimesh.Trimesh(P, T, process=False).edges_unique; acc = np.zeros_like(P); cn = np.zeros(len(P)); [(np.add.at(acc, e[:, a], P[e[:, b_]]), np.add.at(cn, e[:, a], 1)) for a, b_ in ((0, 1), (1, 0))]; P = P * .7 + acc / cn[:, None] * .3 + n * THICK * 1.6; n = np.asarray(trimesh.Trimesh(P, T, process=False).vertex_normals)
    fine[s] = (P, T, Tu, n, w8)
for l, cnt in enumerate((None, 620, 150)):
    for s in 'LR':
        P, T, Tu, n, w8 = fine[s]
        if cnt is None: parts.append((l, s, P, n, T, w8)); continue
        pv, pf = fs.simplify(P.astype(np.float32), T.astype(np.int32), target_count=cnt, agg=3); j = cKDTree(P).query(pv)[1]; parts.append((l, s, pv.astype(float), n[j], pf, w8[j]))
# ------------------------------------------------ the wrist of the glove: a hem, and gathered leather that fills the cuff
U8 = np.zeros((len(V), len(BN))); np.add.at(U8, (np.arange(len(V))[:, None], A['skinIndex'].reshape(-1, 4).astype(int)), A['skinWeight'].reshape(-1, 4) / 255.); TIGHT = .2 # how much closer the mouth of the cuff lies round the wrist
def axis(s): a = unit(H['Middle2' + s] - H['Wrist' + s]) * .5 + unit(H['Wrist' + s] - H['LowerArm' + s]) * .5; return unit(a)
def tighten(P, w, s): # the sleeve narrows towards its mouth
    ax = axis(s); q = P - H['Wrist' + s]; d = q @ ax - CUT; m = (w[:, [BN.index(n) for n in own(s)] + [BN.index('LowerArm' + s)]].sum(1) > .5) & (np.linalg.norm(P - H['Middle1' + s], axis=1) < .3) & (d < .03); k = np.clip((d + .12) / .12, 0, 1); k = TIGHT * k * k * (3 - 2 * k) * m; c = MID[s] + ax * ((P - MID[s]) @ ax)[:, None]; return c + (P - c) * (1 - k)[:, None]
MID, HEM = {}, {}
if GLOVE:
    for s in 'LR':
        ax = axis(s); e1 = unit(np.cross(ax, [0, 0, 1.])); e2 = np.cross(ax, e1); arm = U8[:, [BN.index(n) for n in own(s)] + [BN.index('LowerArm' + s)]].sum(1) > .5; d = (V - H['Wrist' + s]) @ ax - CUT; sl = arm & (d > -.014) & (d < .001) & (np.linalg.norm(V - H['Wrist' + s], axis=1) < .12); hp, hw = fine[s][0], fine[s][4]; hd = (hp - H['Wrist' + s]) @ ax - CUT; ring = hp[(hd > .004) & (hd < .03)]; MID[s] = H['Wrist' + s] + ((ring - H['Wrist' + s]).mean(0) @ e1) * e1 + ((ring - H['Wrist' + s]).mean(0) @ e2) * e2
        def radii(P, n=24): # the outermost points round the axis
            q = P - MID[s]; an, ra = np.arctan2(q @ e2, q @ e1), np.hypot(q @ e1, q @ e2); g_ = np.arange(n) / n * 2 * np.pi - np.pi; o = np.array([max(ra[np.abs((an - x + np.pi) % (2 * np.pi) - np.pi) < .17], default=np.nan) for x in g_]); o = np.interp(np.arange(n), np.where(~np.isnan(o))[0], o[~np.isnan(o)]); f = np.fft.fft(o); f[7:n - 6] = 0; return g_, np.fft.ifft(f).real
        g_, rc = radii(V[sl]); _, rw = radii(ring); rc = rc * (1 - TIGHT); print(s, 'cuff %.3f wrist %.3f m' % (rc.mean(), rw.mean())); wm = U8[sl].mean(0); wm /= wm.sum(); wh = hw[(hd > .01) & (hd < .03)].mean(0); wh /= wh.sum(); PR = [(-.034, .46, -1), (-.016, .62, -1), (-.004, .76, -1), (.004, .66, -1), (.010, .42, -1), (.0135, .20, .0012), (.0150, .16, .0030), (.0175, .10, .0036), (.0200, .06, .0030), (.0212, .02, .0010), (.0214, 0, -.0030)]; HEM[s] = CUT + .0143
        for l, sg in enumerate((40, 16, 8)):
            pr = PR if l == 0 else [PR[i] for i in ((0, 2, 4, 7, 10) if l == 1 else (0, 3, 10))]; th = np.arange(sg) / sg * 2 * np.pi - np.pi; P = []; w_ = []
            for d_, k, lip in pr:
                rr = np.interp(th, np.r_[g_, np.pi], np.r_[rw, rw[0]]) * (1 - k) + np.interp(th, np.r_[g_, np.pi], np.r_[rc, rc[0]]) * k + (lip if lip != -1 else .0012 * np.sin(th * 9 + 2 * np.sin(th * 2)) * (l == 0)); P.append(MID[s] + ax * (d_ + CUT) + np.cos(th)[:, None] * rr[:, None] * e1 + np.sin(th)[:, None] * rr[:, None] * e2); m = np.clip((d_ + .004) / .02, 0, 1); w_.append(np.tile(wm * (1 - m) + wh * m, (sg, 1)))
            P, w_ = np.concatenate(P), np.concatenate(w_); i, j = np.meshgrid(np.arange(len(pr) - 1), np.arange(sg), indexing='ij'); a_, b_, c_, d2 = (x.ravel() for x in (i * sg + j, i * sg + (j + 1) % sg, (i + 1) * sg + (j + 1) % sg, (i + 1) * sg + j)); T = np.concatenate([np.stack([a_, b_, c_], 1), np.stack([a_, c_, d2], 1)]); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); ce = P[T].mean(1) - MID[s]; 
            if ((fn * (ce - (ce @ ax)[:, None] * ax)).sum(1)).mean() < 0: T = T[:, ::-1].copy()
            parts.append((l, s, P, np.asarray(trimesh.Trimesh(P, T, process=False).vertex_normals), T, w_))
at = xatlas.Atlas(); SC = (1., .42, .2)
for l, s, P, n, T, w8 in parts: at.add_mesh((P * SC[l]).astype(np.float32), T.astype(np.uint32))
co = xatlas.ChartOptions(); co.max_cost = 9; co.normal_deviation_weight = .8; co.max_iterations = 3; po = xatlas.PackOptions(); po.padding = 3; po.bilinear = True; po.rotate_charts = True
lo_, hi_ = 1000., 9000. # as many pixels per metre as fit in the strip: laid out in columns of 512
for _ in range(14):
    mid = (lo_ + hi_) / 2; a2 = xatlas.Atlas(); [a2.add_mesh((P * SC[l]).astype(np.float32), T.astype(np.uint32)) for l, s, P, n, T, w8 in parts]; po.texels_per_unit = mid; po.resolution = ST - 4; a2.generate(co, po); fits = a2.atlas_count <= TS // ST and a2.width <= ST and a2.height <= ST; lo_, hi_ = (mid, hi_) if fits else (lo_, mid)
    if fits: at = a2
print('strip', at.width, at.height, 'sheets', at.atlas_count, 'px a metre %.0f' % lo_)
Pv, Nv, Uv, Wv, IX, g, FT, FL, FS = [], [], [], [], {0: [], 1: [], 2: []}, 0, [], [], []
for k, (l, s, P, n, T, w8) in enumerate(parts):
    vm, ix, uv = at[k]; ma = at.get_mesh_vertex_assignment(k) if hasattr(at, 'get_mesh_vertex_assignment') else None; sh = ma[0] if ma is not None else np.zeros(len(vm), int); Pv.append(P[vm]); Nv.append(n[vm]); Uv.append(uv * [at.width, at.height] + np.stack([sh * ST + 2, np.full(len(vm), 2)], 1)); Wv.append(w8[vm]); IX[l].append(ix.astype(int) + g); FT.append(ix.astype(int) + g); FL += [l] * len(ix); FS += [s] * len(ix); g += len(vm)
Pv, Nv, Uv, Wv, FT, FL, FS = np.concatenate(Pv), np.concatenate(Nv), np.concatenate(Uv), np.concatenate(Wv), np.concatenate(FT), np.array(FL), np.array(FS)
# ------------------------------------------------ colours of the strip
idm = np.zeros((ST, TS), np.int32)
for t, q in enumerate((Uv[FT] * 16 - 8).round().astype(np.int32)): cv2.fillConvexPoly(idm, q, t + 1, shift=4)
yy, xx = np.where(idm > 0); t = idm[yy, xx] - 1; a, b_, c = (Uv[FT[t, i]] for i in range(3)); p = np.stack([xx + .5, yy + .5], 1); v0, v1, v2 = b_ - a, c - a, p - a; den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; den = np.where(np.abs(den) < 1e-9, 1e-9, den); w1 = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / den; w2 = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / den; bc = np.clip(np.stack([1 - w1 - w2, w1, w2], 1), 0, 1); bc /= bc.sum(1, keepdims=True)
Q = (Pv[FT[t]] * bc[..., None]).sum(1); Nq = unit((Nv[FT[t]] * bc[..., None]).sum(1)); l0 = FL[t] == 0; photo = cv2.imread(f'{data}/textures/skin_young_caucasian_male.jpg').astype(np.float32); hs, wsz = photo.shape[:2]; print('skin photograph', photo.shape)
first = {s: np.where((FL == 0) & (FS == s))[0][0] for s in 'LR'}; skinny = t < sum(len(fine[s][1]) for s in 'LR'); mu = np.zeros((len(Q), 2))
for s in 'LR': m = skinny & (FS[t] == s); tu = fine[s][2][t[m] - first[s]]; mu[m] = (UV[tu] * bc[m][..., None]).sum(1)
j = np.where(~skinny)[0]; nn = np.where(skinny)[0]; mu[j] = mu[nn][cKDTree(np.c_[Q[nn], Nq[nn] * .01]).query(np.c_[Q[j], Nq[j] * .01])[1]]
def pick(I): # finer than a point: the photograph is taken as it is
    x, y = (mu[:, 0] * wsz - .5).astype(np.float32), ((1 - mu[:, 1]) * hs - .5).astype(np.float32); return np.concatenate([cv2.remap(I, x_[:, None], y_[:, None], cv2.INTER_CUBIC).reshape(len(x_), -1) for x_, y_ in zip(np.array_split(x, len(x) // 30000 + 1), np.array_split(y, len(x) // 30000 + 1))])
skin = pick(photo); gray = photo.mean(2); high = (gray - cv2.GaussianBlur(gray, (0, 0), wsz / 340)); rel = pick(high)[:, 0]
occ = np.zeros(len(Pv)); rays = {}; rs = np.random.default_rng(3); dirs = unit(rs.normal(size=(90, 3)))
for s in 'LR': rays[s] = Ray(trimesh.Trimesh(fine[s][0], fine[s][1], process=False))
vs = np.array(['L' if x > 0 else 'R' for x in Pv[:, 0]]); wa = np.zeros(len(Pv))
for d in dirs:
    c = Nv @ d
    for s in 'LR':
        j = np.where((c > .08) & (vs == s))[0]; hit = rays[s].intersects_any(Pv[j] + Nv[j] * .0025, np.tile(d, (len(j), 1))); occ[j] += c[j] * ~hit; wa[j] += c[j]
occ = np.clip(occ / np.maximum(wa, 1e-6), 0, 1); oq = (occ[FT[t]] * bc).sum(1)[:, None]; up = Nq[:, 1:2]
if GLOVE: # black leather: the folds of the skin under it, and the soft lights of a studio in it
    from scipy.ndimage import map_coordinates
    vol = [np.random.default_rng(i).random((48, 48, 48)).astype(np.float32) for i in range(3)]; noise = lambda p, i=0: map_coordinates(vol[i], (p % 48).T, order=1, mode='grid-wrap') * 2 - 1
    wt = (Wv[FT[t]] * bc[..., None]).sum(1); wt /= np.maximum(wt.sum(1, keepdims=True), 1e-6); sd = FS[t]; SEAM = [(-.0052, .55, .0009), (-.0024, .8, .0010), (.0006, 1., .0012), (.0036, .7, .0010), (.0064, .4, .0009)]
    def height(P): # millimetres: where the leather folds, across every joint, over the ball of the thumb and round the wrist
        h_ = np.zeros(len(P))
        for s in 'LR':
            i = np.where(sd == s)[0]; p = P[i]; hh = np.zeros(len(i)); fing = np.zeros(len(i)); pu = 0; ax = axis(s); wob = noise(p * 70, 0) * .0011 + noise(p * 190, 1) * .0004; lat = unit(H['Index1' + s] - H['Pinky1' + s]); lat = unit(lat - ax * (lat @ ax)); q = p - H['Wrist' + s]; along, side = q @ ax, q @ lat
            for f in FG + ['Thumb']:
                bs = [f + n + s for n in ('1234' if f != 'Thumb' else '123')]; bs = [b for b in bs if b in H]; W_ = wt[i][:, [BN.index(b) for b in bs]]; on = W_.sum(1); arc = 0; u = np.zeros(len(i)); joints = []
                for k, b in enumerate(bs): d = unit(E[b] - H[b]); joints.append(arc); u += W_[:, k] * (arc + (p - H[b]) @ d); arc += np.linalg.norm(E[b] - H[b])
                u /= np.maximum(on, 1e-3); m = np.clip((on - .35) / .4, 0, 1); fing += m
                for k, j_ in enumerate(joints[1:] if f != 'Thumb' else joints):
                    amp = .75 + .5 * np.sin(k * 5.1 + len(f) * 2.3)
                    for o_, a_, wd in SEAM: x = (u - j_ - o_ * (1 + .25 * np.sin(k * 3 + len(f))) - wob) / wd; hh -= m * amp * a_ * np.exp(-x * x) * (.55 + .45 * noise(p * 60 + k * 7, 2)) * .34
                hh += m * .11 * noise(np.stack([u * 330, p @ lat * 45, p[:, 2] * 45 + len(f)], 1), 1) # small folds between the joints
            palm = np.clip(1 - fing, 0, 1); web = np.exp(-((p - (H['Thumb2' + s] * .55 + H['Index1' + s] * .45)) ** 2).sum(1) / .026 ** 2); dg = unit(H['Thumb2' + s] - H['Index1' + s]); hh += (.10 + .34 * web) * np.maximum(palm, web) * noise(np.stack([p @ ax * 230 + noise(p * 40, 2) * 1.2, p @ dg * 42, p @ np.cross(ax, dg) * 42], 1), 0); hh += palm * .17 * noise(p * 95, 2); wr = np.exp(-((along - .012) / .016) ** 2) * palm
            for o_ in (-.004, .001, .007, .0125, .019, .026): hh -= wr * .30 * np.exp(-((along - o_ - wob * 1.8 - side * .06 * np.sin(o_ * 900)) / .0012) ** 2)
            hem = along - HEM[s]; g_ = hem < .009; an = np.arctan2(q @ np.cross(ax, lat), side); hh[g_] = .3 * noise(np.stack([an[g_] * 6, along[g_] * 60, an[g_] * 0], 1), 1) - .5 * np.exp(-((hem[g_] - .0014) / .0006) ** 2) - .3 * np.exp(-((hem[g_] - .0050) / .0005) ** 2) * (np.sin(an[g_] * 90) > -.3); h_[i] = hh
        return h_ * .001
    h0 = height(Q); ep = .0004; grad = np.stack([(height(Q + np.eye(3)[i] * ep) - h0) / ep for i in range(3)], 1); grad -= Nq * (grad * Nq).sum(1, keepdims=True); n2 = unit(Nq - grad * 1.5); soft = h0 * 1000; dent = np.clip(1 + soft * 1.1, .35, 1.15)[:, None]; grain = rs.normal(size=(ST, TS)).astype(np.float32); grain = (cv2.GaussianBlur(grain, (0, 0), 1.1) * 2.2)[yy, xx][:, None]; shine = 0
    for d, k, e in (((.45, .55, .7), .50, 14), ((-.45, .55, .7), .50, 14), ((0, .5, -.85), .44, 11), ((1, .25, .0), .34, 12), ((-1, .25, .0), .34, 12), ((.2, .1, 1), .30, 22), ((-.2, .1, 1), .30, 22)): shine = shine + k * np.clip(n2 @ unit(np.array(d)), 0, 1)[:, None] ** e
    v = (20 + 12 * n2[:, 1:2].clip(-.5, 1) + 190 * shine + grain) * (.35 + .65 * oq) * dent; col = np.clip(v, 4, 215) * np.array([1.05, 1., .96])
else: # his own colour: the hands of the photograph
    ph = cv2.imread(f'{HERE}/../../public/humans/{name}_front.webp', cv2.IMREAD_UNCHANGED).astype(np.float32); hh = ph.shape[0]; z = ph[int(hh * .475):int(hh * .545)].reshape(-1, 4); z = z[(z[:, 3] > 250) & (z[:, 2] > z[:, 0] * 1.35) & (z[:, 2] > 110)][:, :3]; want = np.median(z, 0); print('skin of the photograph', want.round())
    lum = skin.mean(1, keepdims=True); have = np.median(skin, 0); col = want * (skin / have) ** .8; col = col + rel[:, None] * 1.5; shade = (.5 + .5 * oq ** .8) * (.97 + .10 * up); lit = 0
    for d in ((.5, .6, .62), (-.5, .6, .62), (0, .6, -.8)): lit = lit + np.clip(Nq @ unit(np.array(d)), 0, 1)[:, None] ** 3
    col = col * shade * (.93 + .20 * lit); col[:, 0:1] *= (.86 + .14 * oq); col[:, 1:2] *= (.93 + .07 * oq) # blood in the shade
def spread(x, bg): im = np.zeros((ST, TS, x.shape[1]), np.float32) + np.array(bg, np.float32); im[yy, xx] = x; _, lb = cv2.distanceTransformWithLabels((idm == 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); lut = np.zeros((lb.max() + 1, x.shape[1]), np.float32); lut[lb[yy, xx]] = im[yy, xx]; return lut[lb]
strip = spread(col, [0] * 3).clip(0, 255); hm_ = spread((rel if not GLOVE else soft)[:, None], [0])[..., 0]; gx, gy = cv2.Sobel(hm_, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(hm_, cv2.CV_32F, 0, 1, ksize=3) / 8; kb = 1.6 * lo_ / 1000 if GLOVE else .05; bump = unit(np.dstack([-gx * kb, -gy * kb, np.ones_like(gx)])); edge = cv2.erode((idm > 0).astype(np.uint8), np.ones((3, 3), np.uint8)); bump[edge == 0] = [0, 0, 1]
old = cv2.imread(f'{src}/{name}.webp'); oldn = cv2.imread(f'{src}/{name}_n.webp'); assert old.shape[0] == TS, 'has its hands already'; q = [cv2.IMWRITE_WEBP_QUALITY]; os.makedirs(out, exist_ok=True)
if GLOVE: # the shadow of the old hand on the coat beside it: as light as the cloth around it
    F0, uv0 = A['index0'].reshape(-1, 3).astype(int), A['uv'].reshape(-1, 2) / 65535. * TS; hand = [H[n + s] for s in 'LR' for n in ('Wrist', 'Middle1', 'Middle3', 'Index2', 'Pinky2')]; near = cKDTree(np.array(hand)); gi = np.zeros((TS, TS), np.int32)
    for t_, q_ in enumerate((uv0[F0] * 16 - 8).round().astype(np.int32)): cv2.fillConvexPoly(gi, q_, t_ + 1, shift=4)
    y_, x_ = np.where(gi > 0); f_ = F0[gi[y_, x_] - 1]; a, b_, c = (uv0[f_[:, i]] for i in range(3)); p = np.stack([x_ + .5, y_ + .5], 1); v0, v1, v2 = b_ - a, c - a, p - a; den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; den = np.where(np.abs(den) < 1e-9, 1e-9, den); w1 = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / den; w2 = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / den; bc_ = np.stack([1 - w1 - w2, w1, w2], 1); inside = bc_.min(1) > -.03; bc_ = np.clip(bc_, 0, 1); P_ = (V[f_] * bc_[..., None]).sum(1); side = np.abs(P_[:, 0]); dist = near.query(P_)[0]; coat = inside & (dist < .24) & (side < .30) & (side > .12) & (P_[:, 1] > .69) & (P_[:, 1] < .965)
    P_, y_, x_, dist = P_[coat], y_[coat], x_[coat], dist[coat]; c_ = old[y_, x_].astype(np.float32); v = c_.mean(1); cell = np.unique(np.floor(P_ / .006).astype(int), axis=0, return_inverse=True); ci = cell[1].ravel(); n_ = np.bincount(ci); cp = np.stack([np.bincount(ci, P_[:, i]) / n_ for i in range(3)], 1); cv_ = np.bincount(ci, v) / n_; tree = cKDTree(cp); L_ = np.array([cv_[i].mean() for i in tree.query_ball_point(cp, .015)]); E_ = np.array([np.percentile(cv_[i], 66) for i in tree.query_ball_point(cp, .07)]); E_ = np.array([E_[i].mean() for i in tree.query_ball_point(cp, .04)])
    kn = tree.query(P_, k=4); wk = 1 / (kn[0] + 1e-4); wk /= wk.sum(1, keepdims=True); gain = ((np.clip(E_ / np.maximum(L_, 30), 1, 1.7) ** .9)[kn[1]] * wk).sum(1); m_ = np.clip((.24 - dist) / .06, 0, 1); g_ = 1 + (gain - 1) * m_; want_ = np.median(c_[v > np.percentile(v, 60)], 0); want_ = want_ / want_.mean(); gm = np.zeros((TS, TS, 3), np.float32); gm[y_, x_] = np.stack([g_, m_, np.ones_like(g_)], 1); near_ = cv2.GaussianBlur(gm, (7, 7), 1.5); hole = (gm[..., 2] == 0) & (near_[..., 2] > .25); own_ = np.zeros((TS, TS), bool); yo, xo = np.where(gi > 0); own_[yo[inside & ~coat], xo[inside & ~coat]] = True; hole &= ~own_; gm[hole] = near_[hole] / near_[hole][:, 2:] # the points on the edges of the triangles as those beside them
    y_, x_ = np.where(gm[..., 2] > 0); g_, m_ = gm[y_, x_, 0], gm[y_, x_, 1][:, None]; c_ = old[y_, x_].astype(np.float32); old[y_, x_] = np.clip(c_ * g_[:, None] * (1 - m_) + c_.mean(1, keepdims=True) * g_[:, None] * want_ * m_, 0, 250); print('coat made lighter at', int((g_ > 1.05).sum()), 'pixels')
cv2.imwrite(f'{out}/{name}.webp', np.vstack([old, strip.round().astype(np.uint8)]), q + [90]); cv2.imwrite(f'{out}/{name}_n.webp', np.vstack([oldn, cv2.resize(((bump * .5 + .5) * 255)[..., ::-1].astype(np.float32), (TS // 2, ST // 2), interpolation=cv2.INTER_AREA).round().astype(np.uint8)]), q + [86])
# ------------------------------------------------ the old hands are cut off below the band or the cuff
U = A['uv'].reshape(-1, 2) / 65535. * [1, TS / (TS + ST)]; N = A['normal'].reshape(-1, 3) / 127.; W8 = np.zeros((len(V), len(BN))); np.add.at(W8, (np.arange(len(V))[:, None], A['skinIndex'].reshape(-1, 4).astype(int)), A['skinWeight'].reshape(-1, 4) / 255.); R_, AO = A['rough'] / 255., A['ao'] / 255.
att = np.hstack([V, U, N, W8, R_[:, None], AO[:, None]]); F = [A[f'index{i}'].reshape(-1, 3).astype(int) for i in range(3)]; add = []
def cut(F, s):
    global att; arm = W8all[:, [BN.index(n) for n in own(s)] + [BN.index('LowerArm' + s)]].sum(1) > .5; ax = unit(H['Middle2' + s] - H['Wrist' + s]) * .5 + unit(H['Wrist' + s] - H['LowerArm' + s]) * .5; ax = unit(ax); d = (att[:, :3] - H['Wrist' + s]) @ ax - CUT; near = np.linalg.norm(att[:, :3] - H['Middle1' + s], axis=1) < .24; mine = (arm & near)[F].any(1) & near[F].all(1); beyond = d[F] > 0; k = beyond.sum(1); keep = F[~mine | (k == 0)]; new = []
    for f in F[mine & (k > 0) & (k < 3)]: # a triangle across the cut keeps the part above
        i = list(f); poly = []
        for a_, b in ((0, 1), (1, 2), (2, 0)):
            p, q = i[a_], i[b]
            if d[p] <= 0: poly.append(p)
            if (d[p] > 0) != (d[q] > 0): x = d[p] / (d[p] - d[q]); att = np.vstack([att, att[p] * (1 - x) + att[q] * x]); poly.append(len(att) - 1)
        new += [[poly[0], poly[m], poly[m + 1]] for m in range(1, len(poly) - 1)]
    return np.concatenate([keep, np.array(new, int).reshape(-1, 3)])
if GLOVE:
    for s in 'LR': att[:, :3] = tighten(att[:, :3], W8, s)
for i in range(3):
    for s in 'LR': W8all = att[:, 8:8 + len(BN)]; F[i] = cut(F[i], s)
g = len(att); att = np.vstack([att, np.hstack([Pv, np.stack([Uv[:, 0] / TS, (Uv[:, 1] + TS) / (TS + ST)], 1), Nv, Wv, np.full((len(Pv), 1), GLOSS if GLOVE else .502), (.35 + .65 * occ)[:, None]])]); F = [np.concatenate([F[i]] + [x + g for x in IX[i]]) for i in range(3)]
use, inv = np.unique(np.concatenate([f.ravel() for f in F]), return_inverse=True); att = att[use]; k = 0; G = []
for f in F: G.append(inv.ravel()[k:k + f.size].reshape(-1, 3)); k += f.size
V, U, N, W8, R_, AO = att[:, :3], att[:, 3:5], unit(att[:, 5:8]), att[:, 8:8 + len(BN)], att[:, -2], att[:, -1]; top = np.argsort(-W8, 1)[:, :4]; ww = np.take_along_axis(W8, top, 1); ww /= ww.sum(1, keepdims=True); w8 = np.round(ww * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); lo, hi = V.min(0), V.max(0)
arr = [('position', np.round((V - lo) / (hi - lo) * 65535).astype('<u2')), ('uv', np.round(U.clip(0, 1) * 65535).astype('<u2')), ('normal', np.round(N * 127).astype('i1')), ('skinIndex', top.astype('u1')), ('skinWeight', w8.astype('u1')), ('rough', np.round(R_ * 255).astype('u1')), ('ao', np.round(AO * 255).clip(0, 255).astype('u1'))] + [(f'index{i}', x.astype('<u2').ravel()) for i, x in enumerate(G)]; assert len(V) < 65536
raw = b''; meta = dict(count=len(V), lo=lo.tolist(), hi=hi.tolist(), bones=[[x[0], x[1], H[x[0]].round(5).tolist(), E[x[0]].round(5).tolist()] for x in M['bones']], arrays=[])
for n, x in arr: raw += b'\0' * (-len(raw) % 4); meta['arrays'].append([n, x.dtype.str[1:], len(raw), x.size]); raw += x.tobytes()
j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(f'{out}/{name}.bin', 'wb').write(struct.pack('<4sI', b'DWH1', len(j)) + j + raw); print(name, 'corners', len(V), 'triangles', [len(x) for x in G], [os.path.getsize(f'{out}/{name}{e}') // 1024 for e in ('.bin', '.webp', '_n.webp')], 'KB'); cv2.imwrite(f'{out}/{name}-strip.png', strip.astype(np.uint8))
