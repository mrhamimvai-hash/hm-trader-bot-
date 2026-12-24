"""Builds the realistic people: public/humans/<name>.bin (mesh) + <name>.webp / <name>_n.webp (textures).

    python3 tools/humans.py <folder of ara3d-data/assets> [name ...]

Body, skin photos, clothes, shoes and hair are MakeHuman data (CC0). Vests, packs, helmets, caps,
masks, pads and their textures are made here. The skeleton uses the bone names of the animation clips.
"""
import gzip, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SRC = sys.argv[1] if len(sys.argv) > 1 else ''
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'humans')

def pack(f):
    b = gzip.decompress(open(os.path.join(SRC, f), 'rb').read()); n = struct.unpack_from('<I', b, 4)[0]
    j = json.loads(b[8:8 + n]); s = (8 + n + 3) // 4 * 4
    T = dict(Uint32Array='<u4', Float32Array='<f4', Uint8Array='u1', Uint16Array='<u2')
    return j['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], s + a['offset']) for a in j['arrays']}

# ---------------------------------------------------------------- skeleton: our bone -> (parent, joint head, joint tail)
B = {'Body': (None, 'root____head', 'spine05____head'), 'Hips': ('Body', 'spine05____head', 'spine04____head'), 'Abdomen': ('Hips', 'spine04____head', 'spine03____head'),
     'Torso': ('Abdomen', 'spine03____head', 'spine02____head'), 'Chest': ('Torso', 'spine02____head', 'neck01____head'), 'Neck': ('Chest', 'neck01____head', 'head____head'), 'Head': ('Neck', 'head____head', 'head____tail')}
for s in 'LR':
    B[f'Shoulder{s}'] = ('Chest', f'clavicle.{s}____head', f'upperarm01.{s}____head'); B[f'UpperArm{s}'] = (f'Shoulder{s}', f'upperarm01.{s}____head', f'lowerarm01.{s}____head')
    B[f'LowerArm{s}'] = (f'UpperArm{s}', f'lowerarm01.{s}____head', f'wrist.{s}____head'); B[f'Wrist{s}'] = (f'LowerArm{s}', f'wrist.{s}____head', f'finger3-1.{s}____head')
    for i, n in enumerate(['Index', 'Middle', 'Ring', 'Pinky']):
        B[f'{n}1{s}'] = (f'Wrist{s}', f'metacarpal{i + 1}.{s}____head', f'finger{i + 2}-1.{s}____head')
        for k in (1, 2, 3): B[f'{n}{k + 1}{s}'] = (f'{n}{k}{s}', f'finger{i + 2}-{k}.{s}____head', f'finger{i + 2}-{k}.{s}____tail')
    for k in (1, 2, 3): B[f'Thumb{k}{s}'] = (f'Wrist{s}' if k == 1 else f'Thumb{k - 1}{s}', f'finger1-{k}.{s}____head', f'finger1-{k}.{s}____tail')
    B[f'UpperLeg{s}'] = ('Body', f'upperleg01.{s}____head', f'lowerleg01.{s}____head'); B[f'LowerLeg{s}'] = (f'UpperLeg{s}', f'lowerleg01.{s}____head', f'foot.{s}____head')
    B[f'Foot{s}'] = (f'LowerLeg{s}', f'foot.{s}____head', f'foot.{s}____tail'); B[f'PT{s}'] = (f'Foot{s}', f'toe2-1.{s}____head', f'toe2-3.{s}____tail')
NAMES = list(B)
def ours(n):
    s = n[-1] if n[-2:] in ('.L', '.R') else ''; k = n[:-2] if s else n
    if k in ('root', 'pelvis'): return 'Body'
    if k.startswith('spine'): return {'5': 'Hips', '4': 'Abdomen', '3': 'Torso', '2': 'Chest', '1': 'Chest'}[k[-1]]
    if k == 'breast': return 'Chest'
    if k.startswith('neck'): return 'Neck'
    for a, b in dict(clavicle='Shoulder', shoulder='Shoulder', upperarm='UpperArm', lowerarm='LowerArm', wrist='Wrist', upperleg='UpperLeg', lowerleg='LowerLeg', foot='Foot', toe='PT').items():
        if k.startswith(a): return b + s
    F = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']
    if k.startswith('metacarpal'): return F[int(k[-1])] + '1' + s
    if k.startswith('finger'): i, j = int(k[6]), int(k[8]); return f'{F[i - 1]}{j if i == 1 else j + 1}{s}'
    return 'Head'

# ---------------------------------------------------------------- shape
class Human:
    def __init__(h, gender, race, muscle, weight, height, morphs):
        meta, h.a = pack('base.pack'); tm, t = pack('targets.pack'); h.v = h.a['positions'].reshape(-1, 3).astype(np.float64).copy(); used = {}
        base = h.v.copy(); twin = np.concatenate([(((base[i:i + 300, None] * [-1, 1, 1]) - base[None]) ** 2).sum(2).argmin(1) for i in range(0, len(base), 300)]); quad = h.faces()[0]
        def near(j): q = np.unique(quad[(quad == j).any(1)]); return q[q != j] if len(q) > 1 else np.array([j])
        def add(n, w):
            if abs(w) < 1e-3: return
            if n not in tm['targets']: raise SystemExit(f'no target {n}')
            o, c, q = tm['targets'][n]; i = t['idx'][o:o + c]
            d = np.zeros_like(h.v)
            for ax, k in enumerate('xyz'): d[i, ax] = q * (t[k + 'lo'][o:o + c].astype(np.int32) | (t[k + 'hi'][o:o + c].astype(np.int32) << 8)).astype(np.uint16).astype(np.int16)
            if n.startswith('macrodetails/'): # a few points are wrong on one side only: take the side that agrees with its neighbours
                bad = np.where(np.abs(d * [-1, 1, 1] - d[twin]).max(1) > .02)[0]; off = {j: np.abs(d[j] - d[near(j)].mean(0)).sum() for j in {*bad, *twin[bad]}}
                for j in bad:
                    if off[j] > off[twin[j]]: d[j] = d[twin[j]] * [-1, 1, 1]
            h.v += w * d
            used[n] = w
        for r, w in race.items(): add(f'macrodetails/{r}-{gender}-young', w)
        for mu, mw in (('averagemuscle', 1 - muscle), ('maxmuscle', muscle)):
            for we, ww in (('averageweight', 1 - weight), ('maxweight', weight)):
                add(f'macrodetails/universal-{gender}-young-{mu}-{we}', mw * ww); add(f'macrodetails/proportions/{gender}-young-{mu}-{we}-idealproportions', mw * ww * .8)
        for n, w in morphs.items(): add(n, w)
        h.joints = {k: h.v[np.array(i)].mean(0) for k, i in meta['joints'].items()}
        body = h.v[:13380]; k = height / (body[:, 1].max() - body[:, 1].min()); h.k = k; h.floor = body[:, 1].min()
        # skin weights on our bones
        m = np.array([NAMES.index(ours(b['name'])) for b in meta['bones']]); h.w = np.zeros((len(h.v), len(NAMES))); off = h.a['wOff']
        rows = np.repeat(np.arange(len(h.v)), np.diff(off)); np.add.at(h.w, (rows, m[h.a['wBone']]), h.a['wVal']); h.w /= np.maximum(h.w.sum(1, keepdims=True), 1e-9)
        h.parts = []
    def faces(h): return h.a['faceVerts'].reshape(-1, 4), h.a['faceUVs'].reshape(-1, 4), h.a['uvs'].reshape(-1, 2)
    def proxy(h, name):
        m, a = pack(f'proxies/{name}.pack'); r = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); s = np.array([abs(h.v[i][ax] - h.v[j][ax]) / d for ax, (i, j, d) in enumerate(m['scale'])])
        v = (h.v[r] * w[..., None]).sum(1) + a['offsets'].reshape(-1, 3) * s; W = (h.w[r] * w[..., None]).sum(1); f = []; u = []; o = 0; fv, fu = a['faceVerts'], a['faceUVs']; st = len(fv) // len(a['faceSizes'])
        for i, c in enumerate(a['faceSizes'].tolist()): f.append(list(fv[i * st:i * st + c])); u.append(list(fu[i * st:i * st + c]))
        return dict(v=v, w=W, f=f, u=u, uv=a['uvs'].reshape(-1, 2), hide=a['deleteVerts'])

def normals(v, tri):
    n = np.zeros_like(v); c = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
    for i in range(3): np.add.at(n, tri[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def tris(f): return np.array([(q[0], q[i], q[i + 1]) for q in f for i in range(1, len(q) - 1) if len({q[0], q[i], q[i + 1]}) == 3])

# ---------------------------------------------------------------- gear made here: shells pulled off the body, and rounded boxes
def shell(h, mask, off, uvf, thick=.12, smooth=3):
    """a layer over the body faces whose corners are all in `mask`, `off` out along the normal (decimetres), with a rim"""
    F = h.faces()[0]; F = F[(F < 13380).all(1)]; body = tris(F); n = normals(h.v, body); keep = F[mask[F].all(1)]
    for _ in range(1 if smooth > 9 else 0): # trim single faces that stick out of the outline
        e = np.sort(np.stack([keep, np.roll(keep, -1, 1)], 2), 2).reshape(-1, 2); _, i, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); keep = keep[(c[i.ravel()].reshape(-1, 4) == 1).sum(1) < 2]
    ids, inv = np.unique(keep, return_inverse=True); f = inv.reshape(-1, 4)
    o = off[ids] if isinstance(off, np.ndarray) else off; v = h.v[ids].copy(); edges = np.concatenate([f[:, [i, (i + 1) % 4]] for i in range(4)]); edges = edges[edges[:, 0] != edges[:, 1]]
    key = np.sort(edges, 1); u, cnt = np.unique(key, axis=0, return_counts=True); rim = {tuple(e) for e, c in zip(u, cnt) if c == 1}; on = np.zeros(len(ids), bool); on[[i for e in rim for i in e]] = True
    N = n[ids].copy(); v = v + N * np.reshape(o, (-1, 1))
    for _ in range(smooth): # relax so that a stiff thing does not show every muscle
        s = np.zeros_like(v); c = np.zeros(len(v)); r = np.zeros_like(v); rc = np.zeros(len(v))
        for a, b in ((0, 1), (1, 0)):
            np.add.at(s, u[:, a], v[u[:, b]]); np.add.at(c, u[:, a], 1); m = cnt == 1; np.add.at(r, u[m][:, a], v[u[m][:, b]]); np.add.at(rc, u[m][:, a], 1)
        av = np.where(on[:, None], r / np.maximum(rc, 1)[:, None], s / np.maximum(c, 1)[:, None]); v = v * .45 + av * .55
    d = ((v - h.v[ids]) * N).sum(1); v = v + N * np.maximum(0, np.broadcast_to(o, d.shape) * .7 - d)[:, None]; inner = v - N * thick; q = [list(x) for x in f]; k = len(ids); q += [[b, a, a + k, b + k] for a, b in edges if tuple(sorted((a, b))) in rim]
    V = np.concatenate([v, inner]); uv = uvf(np.concatenate([h.v[ids]] * 2)); W = np.concatenate([h.w[ids]] * 2)
    return dict(v=V, w=W, f=q, u=q, uv=uv)
def rbox(c, size, r, bone, uv=(0, 0, 1, 1), rot=None, seg=3):
    """rounded box: a cube grid pushed onto a rounded surface; each side shows the whole texture patch"""
    V = []; U = []; F = []; s = np.array(size) / 2; r = min(r, s.min() * .98); L = [-1, *(-1 + 2 * (i + 1) / 8 for i in range(7)), 1]; t = []
    for i in range(seg): t.append(-1 + i / seg * .0)
    g = lambda e: np.concatenate([e * -1 + r * (1 - np.cos(np.linspace(0, np.pi / 2, seg + 1))) * 0 + np.linspace(0, r, seg + 1), np.linspace(e - r, e, seg + 1)])
    for ax in range(3):
        a, b = [(1, 2), (2, 0), (0, 1)][ax]
        for sg in (-1, 1):
            ga, gb = g(s[a]), g(s[b]); o = len(V)
            for x in ga:
                for y in gb:
                    p = np.zeros(3); p[ax] = sg * s[ax]; p[a] = x; p[b] = y; core = np.clip(p, -(s - r), s - r); d = p - core; V.append(core + d / max(np.linalg.norm(d), 1e-9) * r); pu, pv = (x / s[a] + 1) / 2, (y / s[b] + 1) / 2
                    if ax == 0: pu, pv = pv, pu
                    if ax == 1: pu, pv = pv, pu
                    U.append((uv[0] + pu * (uv[2] - uv[0]), uv[1] + pv * (uv[3] - uv[1])))
            m = len(gb)
            for i in range(len(ga) - 1):
                for j in range(m - 1): q = [o + i * m + j, o + (i + 1) * m + j, o + (i + 1) * m + j + 1, o + i * m + j + 1]; F.append(q if sg > 0 else q[::-1])
    V = np.array(V); V = V if rot is None else V @ rot.T; V = V + np.array(c); K, inv = np.unique(np.round(V, 4), axis=0, return_inverse=True); inv = inv.ravel(); W = np.zeros((len(K), len(NAMES)))
    if isinstance(bone, str): W[:, NAMES.index(bone)] = 1
    else: W[:] = bone
    return dict(v=K, w=W, f=[[inv[i] for i in q] for q in F], u=F, uv=np.array(U))
def frame(d, up=(0, 1, 0)):
    z = np.array(d, float); z /= np.linalg.norm(z); x = np.cross(up, z); x /= np.linalg.norm(x); return np.stack([x, np.cross(z, x), z], 1)

# ---------------------------------------------------------------- textures
R = np.random.default_rng(7)
def noise(n, cells, oct=4, seed=1):
    r = np.random.default_rng(seed); o = np.zeros((n, n)); a = 1.
    for _ in range(oct):
        g = r.random((cells, cells)); im = Image.fromarray(np.uint8(np.pad(g, 2, mode='wrap') * 255)).resize((int(n * (cells + 4) / cells),) * 2, Image.BICUBIC); p = int(n * 2 / cells); o += a * (np.asarray(im, float)[p:p + n, p:p + n] / 255 - .5); a *= .5; cells *= 2
    return o
def camo(n, cols, scale=5, seed=3):
    out = np.zeros((n, n, 3)) + cols[0]
    for i, c in enumerate(cols[1:]): m = noise(n, scale + i * 2, 5, seed + i * 11); out[m > [.07, .2, .29][min(i, 2)]] = c
    return out
def weave(n, p=3):
    y, x = np.mgrid[0:n, 0:n]; return (np.sin(x * 2 * np.pi / p) * .5 + np.sin(y * 2 * np.pi / p) * .5) * (1 - 2 * (((x // p) + (y // p)) % 2)) * .5
def lum(im): a = np.asarray(im.convert('L'), float) / 255; return a
def img(a): return Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255))
def rgb(x): return np.array([(x >> 16 & 255), (x >> 8 & 255), (x & 255)]) / 255
def fabric(n, base, seed=1): # base colour (n,n,3) or triple -> worn cordura
    a = np.zeros((n, n, 3)) + base; g = 1 + weave(n) * .16 + noise(n, 4, 5, seed) * .4; return a * g[..., None]
def height2normal(h, k): gy, gx = np.gradient(h); n = np.stack([-gx * k, gy * k, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True); return n * .5 + .5
def gear(cols, seed=5):
    """512 px sheet: webbing | plain cloth / hard shell | pouch"""
    n = 512; h = np.zeros((n, n)); c = fabric(n, camo(n, cols, 7, seed), seed); q = n // 2
    y, x = np.mgrid[0:n, 0:n]
    a = (y < q) & (x < q); b = (y % 32 > 7) & (y % 32 < 25) & a; h[b] = 1.; c[b] *= (.8 + weave(n, 4) * .2)[b][:, None]; s = b & (x % 40 < 3); h[s] = .2; c[s] *= .6; e = a & ((y % 32 == 7) | (y % 32 == 25)); c[e] *= .5
    k = (y >= q) & (x < q); c[k] = (np.zeros((n, n, 3)) + cols[0] * .95)[k] * (1 + noise(n, 8, 5, 9) * .25 + noise(n, 64, 2, 4) * .16)[k][:, None]
    p = (y >= q) & (x >= q); yy, xx = y - q, x - q; flap = p & (yy < 96); h[flap] = 1.; c[p & (abs(yy - 96) < 3)] *= .35; st = p & (((yy > 88) & (yy < 90)) | (xx == 10) | (xx == q - 10)) & ((x + y) % 7 < 4); c[st] *= 1.5
    bk = p & (abs(xx - q // 2) < 17) & (yy > 40) & (yy < 150); h[bk] = 1.6; c[bk] = (rgb(0x15171a) * (1 + weave(n, 4) * .3)[..., None])[bk]; hd = p & (abs(xx - q // 2) < 23) & (abs(yy - 108) < 13); h[hd] = 2.4; c[hd] = rgb(0x0c0d0f)
    h = np.asarray(img(h / 3).filter(ImageFilter.GaussianBlur(1)), float) / 255 * 3 + weave(n) * .06 * ~k
    return img(c), img(height2normal(h, 1.6))
GEAR = dict(web=(0, 0, .5, .5), cloth=(.5, 0, 1, .5), hard=(0, .5, .5, 1), pouch=(.5, .5, 1, 1)) # top-left origin

class Atlas:
    N = 2048
    def __init__(t): t.c = Image.new('RGBA', (t.N, t.N), (60, 60, 60, 255)); t.n = Image.new('RGB', (t.N, t.N), (128, 128, 255)); t.slot = {}
    def put(t, name, im, box, src=(0, 0, 1, 1), nrm=None):
        """`src` = the part of the picture that is used, in picture coordinates (top-left origin)"""
        W, H = im.size; cut = lambda q, m: q.crop([round(src[0] * q.width), round(src[1] * q.height), round(src[2] * q.width), round(src[3] * q.height)]).resize((box[2], box[3]), m)
        t.c.paste(cut(im.convert('RGBA'), Image.LANCZOS), box[:2]); t.slot[name] = (box, src)
        if nrm: t.n.paste(cut(nrm.convert('RGB'), Image.LANCZOS), box[:2])
    def uv(t, name, uv): # MakeHuman uv (bottom-left) -> atlas uv (top-left)
        b, s = t.slot[name]; u = (uv[:, 0] - s[0]) / (s[2] - s[0]); v = (1 - uv[:, 1] - s[1]) / (s[3] - s[1]); e = .5 / b[2]
        return np.stack([(b[0] + np.clip(u, e, 1 - e) * b[2]) / t.N, (b[1] + np.clip(v, e, 1 - e) * b[3]) / t.N], 1)

ROUGH = dict(skin=.5, cloth=.86, hair=.55, eye=.08, gear=.8, hard=.42, shoe=.5)
class Build:
    def __init__(s): s.P, s.N, s.U, s.W, s.K, s.I, s.n = [], [], [], [], [], [], 0
    def add(s, m, uv, kind):
        t = tris(m['f']); tu = tris_like(m['f'], m['u']); N = normals(m['v'], t); pair = np.stack([t.ravel(), tu.ravel()], 1); u, inv = np.unique(pair, axis=0, return_inverse=True)
        s.P.append(m['v'][u[:, 0]]); s.N.append(N[u[:, 0]]); s.U.append(uv[u[:, 1]]); s.W.append(m['w'][u[:, 0]]); s.K.append(np.full(len(u), ROUGH[kind])); s.I.append(inv.reshape(-1, 3) + s.n); s.n += len(u)
def tris_like(f, u): return np.array([(p[0], p[i], p[i + 1]) for q, p in zip(f, u) for i in range(1, len(q) - 1) if len({q[0], q[i], q[i + 1]}) == 3])

def write(name, h, b, at):
    P, N, U, W, K, I = (np.concatenate(x) for x in (b.P, b.N, b.U, b.W, b.K, b.I)); P = P.copy(); lift = P[:, 1].min(); P[:, 1] -= lift; P *= h.k
    top = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, top, 1); ww /= ww.sum(1, keepdims=True); w8 = np.round(ww * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    J = {k: [((h.joints[e] - [0, lift, 0]) * h.k).round(5).tolist() for e in (hd, tl)] for k, (_, hd, tl) in B.items()}
    def lod(cell, fine): # far away: vertices in one small cell become one
        part = np.concatenate([np.full(len(p), i) for i, p in enumerate(b.P)]); size = np.where(W[:, NAMES.index('Head')] > .5, cell * fine, cell)[:, None]; key = np.concatenate([np.floor(P / size), part[:, None]], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); q = first[inv.ravel()][I]
        q = q[(q[:, 0] != q[:, 1]) & (q[:, 1] != q[:, 2]) & (q[:, 0] != q[:, 2])]; s = np.sort(q, 1); _, i = np.unique(s, axis=0, return_index=True); return q[i]
    L = [I, lod(.026, .45), lod(.05, .6)]; lo, hi = P.min(0), P.max(0)
    A = [('position', np.round((P - lo) / (hi - lo) * 65535).astype('<u2')), ('uv', np.round(U * 65535).astype('<u2')), ('normal', np.round(N * 127).astype('i1')), ('skinIndex', top.astype('u1')), ('skinWeight', w8.astype('u1')), ('rough', np.round(K * 255).astype('u1'))] + ([('ao', np.round(np.clip(b.ao, .02, 1) * 255).astype('u1'))] if hasattr(b, 'ao') else []) + [(f'index{i}', x.astype('<u2')) for i, x in enumerate(L)]
    raw = b''; meta = dict(count=len(P), lo=lo.tolist(), hi=hi.tolist(), bones=[[n, B[n][0], *J[n]] for n in NAMES], arrays=[])
    for n, x in A: raw += b'\0' * (-len(raw) % 4); meta['arrays'].append([n, x.dtype.str[1:], len(raw), x.size]); raw += x.tobytes()
    assert len(P) < 65536; j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(OUT, exist_ok=True)
    open(f'{OUT}/{name}.bin', 'wb').write(struct.pack('<4sI', b'DWH1', len(j)) + j + raw); at.c.save(f'{OUT}/{name}.webp', quality=84, method=6); at.n.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/{name}_n.webp', quality=80, method=6)
    print(name, len(P), 'verts', [len(x) for x in L], 'tris', [os.path.getsize(f'{OUT}/{name}{e}') // 1024 for e in ('.bin', '.webp', '_n.webp')], 'KB')

def paint(h, w):
    """a grey picture in skin-texture space from one number per body vertex"""
    im = Image.new('L', (2048, 2048)); d = ImageDraw.Draw(im); F, FU, UV = h.faces(); m = (F < 13380).all(1); a = w[F].mean(1)
    for f, g in zip(FU[m & (a > .02)], a[m & (a > .02)]): d.polygon([(UV[i][0] * 2048, (1 - UV[i][1]) * 2048) for i in f], fill=int(min(1, g) * 255))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(9)), float) / 255
def tex(n): return Image.open(os.path.join(SRC, 'textures', n))
def clean(a, k): e = max(4, a.shape[0] // 40); a[..., 3] = np.clip(a[..., 3] * k, 0, 1); a[:e, :, 3] = a[-e:, :, 3] = 0; a[:, :e, 3] = a[:, -e:, 3] = 0
def grade(im, mul, sat=1., con=1.): im = ImageEnhance.Contrast(ImageEnhance.Color(im.convert('RGB')).enhance(sat)).enhance(con); return img(np.asarray(im, float) / 255 * mul)

def person(name, o):
    h = Human(o['gender'], o['race'], o['muscle'], o['weight'], o['height'], o['morphs']); at = Atlas(); b = Build(); v = h.v; J = h.joints; W = lambda *n: sum(h.w[:, NAMES.index(x)] for x in n)
    # --- textures
    sk = [np.asarray(tex(f'skin_{s}.jpg').convert('RGB').resize((2048, 2048)), float) / 255 for s in o['skin']]; skin = sk[0] if len(sk) == 1 else sk[0] * (1 - o['mix']) + sk[1] * o['mix']; skin = skin * o['tone']
    hd = J['head____head']; brow = J['eye.L____head'][1]; hw = W('Head'); mx = np.abs(v[:, 0]); lipy = J['oris05____tail'][1] if 'oris05____tail' in J else brow - .75; face = (v[:, 2] > hd[2] + .1); up = np.clip((v[:, 1] - brow - .42 - o.get('hairline', 0) - np.clip(hd[2] + .9 - v[:, 2], 0, .6) * -.35) / .3, 0, 1)
    hairw = hw * np.where(v[:, 2] > hd[2] + .3, up, np.clip((v[:, 1] - hd[1] + .15) / .15, 0, 1)) * (mx < .74); grain = np.clip(.8 + noise(2048, 512, 2, 77) * .9, 0, 1)
    if o.get('buzz'): m = (paint(h, hairw) * o['buzz'] * grain)[..., None]; skin = skin * (1 - m) + rgb(o['haircol']) * 1.3 * m
    if o.get('beard'):
        jaw = hw * np.clip((brow - .62 - np.clip(mx - .35, 0, .5) * -.85 - v[:, 1]) / .14, 0, 1) * np.clip((v[:, 1] - hd[1] + .12 + np.clip(v[:, 2] - hd[2] - .3, 0, 1) * .45) / .2, 0, 1) * (v[:, 2] > hd[2] + .22); mouth = np.exp(-((v[:, 0] / .3) ** 2 + ((v[:, 1] - brow + .93) / .1) ** 2) ** 2) * (v[:, 2] > hd[2] + .9); m = (paint(h, jaw * (1 - mouth)) * o['beard'] * grain)[..., None]; skin = skin * (1 - m) + rgb(o['haircol']) * 1.2 * m
    skin = grade(img(skin), 1., .94, 1.04); a = np.asarray(skin, float) / 255; L = a.mean(2); hp = L - np.asarray(img(L).filter(ImageFilter.GaussianBlur(5)), float) / 255; sn = img(height2normal(hp * 9 + noise(2048, 256, 2, 5) * .35, 1.))
    at.put('head', skin, (1024, 0, 768, 1296), (.61, .165, 1, .845), sn); at.c.paste((168, 130, 98, 255), (1024 + 712, 1108, 1792, 1296)); at.put('arms', skin, (1024, 1296, 1024, 352), (0, 0, 1, .345), sn)
    hands = skin
    if o.get('gloves'): g = np.asarray(skin.convert('L'), float) / 255; hands = img(((g / g.mean()) ** .8)[..., None] * rgb(o['gloves']) * (1 + weave(2048, 5) * .2)[..., None])
    at.put('hands', hands, (1024, 1648, 640, 236), (.34, .822, .82, 1.), sn)
    of = o['outfit']; src = tex(f'outfit_{of}{o.get("variant", "")}.jpg').convert('RGB').resize((2048, 2048)); nr = f'outfit_{of}_normal.jpg'; A = np.asarray(src, float) / 255
    A = o['cloth'](A, lum(src)); fine = weave(2048, 4); base_n = tex(nr).resize((2048, 2048)) if os.path.exists(os.path.join(SRC, 'textures', nr)) else img(height2normal(lum(src) * 3 + fine * .15, 1.))
    at.put('outfit', img(A), (0, 0, 1024, 1024), nrm=base_n); sh = tex(f'outfit_{o["shoes"]}.jpg').convert('RGB'); x0, y0 = int(sh.width * .8), int(sh.height * .3); ImageDraw.Draw(sh).rectangle((x0, 0, sh.width, y0), fill=(22, 22, 24)); at.put('shoes', grade(sh, o.get('shoetone', np.ones(3)), .7), (0, 1024, 512, 512), nrm=img(height2normal(lum(sh) * 6, 1.)))
    if o.get('hair'): hi = tex(f'hair_{o["hair"]}.png').convert('RGBA'); x = np.asarray(hi, float) / 255; l = x[..., :3].mean(2, keepdims=True); l = l / max(l[x[..., 3] > .5].mean(), .05); hi = img(np.concatenate([np.clip(l, 0, 2.2) * rgb(o['haircol']), x[..., 3:]], 2)); at.put('hair', hi, (512, 1024, 512, 512), nrm=img(height2normal(l[..., 0] * 5, 1.)))
    gc, gn = gear([rgb(c) for c in o['gear']]); at.put('gear', gc, (0, 1536, 512, 512), nrm=gn)
    at.put('eyes', tex(f'eyes_{o.get("eyes", "brown")}.png'), (1792, 0, 256, 256))
    br = np.asarray(tex(f'eyebrows_{o["brow"]}.png').convert('RGBA'), float) / 255; br[..., :3] = rgb(0x2a1c14); clean(br, 1.15); at.put('brow', img(br), (1792, 256, 256, 256)); la = np.asarray(tex('eyelashes_eyelashes02.png').convert('RGBA'), float) / 255; la[..., :3] = .03; clean(la, 1.); at.put('lash', img(la), (1792, 512, 256, 256))
    # --- body, only what shows
    out = h.proxy(f'outfit_{of}'); shoes = h.proxy(f'shoes_{o["shoes"]}'); hide = np.zeros(len(v), bool); hide[out['hide']] = hide[shoes['hide']] = True
    if o.get('hands_only'): hide |= (W(*[n for n in NAMES if n.startswith(('UpperArm', 'LowerArm'))]) > .5) & (v[:, 1] > -99) & False
    F, FU, UV = h.faces(); low_body = W('Body', 'Hips', 'UpperLegL', 'UpperLegR', 'LowerLegL', 'LowerLegR', 'FootL', 'FootR', 'PTL', 'PTR') > .5; ok = (F < 13380).all(1) & (hide[F].sum(1) < 2) & ~low_body[F].any(1); F, FU = F[ok], FU[ok]; c = UV[FU].mean(1); y = 1 - c[:, 1]; reg = dict(head=(c[:, 0] > .612) & (y > .167) & (y < .826), hands=(y > .826) & (c[:, 0] > .342) & (c[:, 0] < .818), arms=(y < .343) & (c[:, 0] < .612))
    seen = np.zeros(len(F), bool)
    for k in ('head', 'hands', 'arms'):
        m = reg[k] & ~seen; seen |= m
        if m.any(): b.add(dict(v=v, w=h.w, f=[list(q) for q in F[m]], u=[list(q) for q in FU[m]]), at.uv(k, UV), 'skin')
    b.weld_from = 0
    for p, slot, kind in ((out, 'outfit', 'cloth'), (shoes, 'shoes', 'shoe'), (h.proxy('eyes_low-poly'), 'eyes', 'eye'), (h.proxy(f'eyebrows_{o["brow"]}'), 'brow', 'hair'), (h.proxy('eyelashes_eyelashes02'), 'lash', 'hair'), *([(h.proxy(f'hair_{o["hair"]}'), 'hair', 'hair')] if o.get('hair') else [])): b.add(p, at.uv(slot, p['uv']), kind)
    # --- gear
    def patch(n, su=1., sv=1.): # uv (0..1, bottom-left) inside a gear patch
        x0, y0, x1, y1 = GEAR[n]; return lambda uv: at.uv('gear', np.stack([x0 + .004 + np.clip(uv[:, 0], 0, 1) * (x1 - x0 - .008), 1 - (y0 + .004) - np.clip(1 - uv[:, 1], 0, 1) * (y1 - y0 - .008)], 1))
    def cyl(q, y0, y1, turns=1.): # wraps the patch round the body, front seam at the back
        cz = J['spine02____head'][2]; a = np.arctan2(q[:, 0], q[:, 2] - cz) / (2 * np.pi) + .5; a = np.abs(((a * 2 * turns) % 2) - 1); return np.stack([a, (q[:, 1] - y0) / (y1 - y0)], 1)
    top = v[:13380][:, 1].max(); torso = np.zeros(len(v), bool); body = np.arange(len(v)) < 13380
    if o.get('vest'):
        y0, y1 = J['spine04____head'][1] - .1, J['neck01____head'][1] - .02; sx = abs(J['upperarm01.L____head'][0]); torso = body & (v[:, 1] > y0) & (v[:, 1] < y1 + .3) & (np.abs(v[:, 0]) < sx * .86) & (W('Neck', 'Head') < .45) & (W('UpperArmL', 'UpperArmR', 'LowerArmL', 'LowerArmR') < .42)
        torso &= (np.abs(v[:, 0]) < sx * np.where(v[:, 1] > J['upperarm01.L____head'][1] - .75, .64, .95)); s = shell(h, torso, o['vest'], lambda q: cyl(q, y0, y1), .22, 16); b.add(s, patch('web')(s['uv']), 'gear')
    if o.get('vest') or o.get('pack'):
        y0, y1 = J['spine04____head'][1] - .1, J['neck01____head'][1] - .02; sv = s['v'][:len(s['v']) // 2] if o.get('vest') else out['v'][(np.abs(out['v'][:, 0]) < 1.7) & (out['v'][:, 1] > y0)]
        def front(x, y, back=False): # how far out the vest or jacket is at this point
            m = (sv[:, 2] < J['spine02____head'][2]) if back else (sv[:, 2] > J['spine02____head'][2]); q = sv[m]; w = np.exp(-(((q[:, 0] - x) ** 2 + (q[:, 1] - y) ** 2) / .08)); return (q[:, 2] * w).sum() / w.sum()
    if o.get('vest'):
        yp = y0 + 1.75; fz = max(front(x, yp) for x in (-.6, 0, .6)); PW = o.get('plate', 2.05); mix2 = np.eye(len(NAMES))[NAMES.index('Chest')] * .7 + np.eye(len(NAMES))[NAMES.index('Torso')] * .3; m = rbox((0, yp, fz - .02), (PW, 2.25, .42), .16, mix2, seg=4); b.add(m, patch('web')(m['uv']), 'gear'); fz += .19
        if not o.get('pack'): m = rbox((0, yp + .1, front(0, yp, True) + .02), (PW, 2.3, .42), .16, mix2, seg=4); b.add(m, patch('web')(m['uv']), 'gear')
        ym = y0 + .62
        for x in (-.92, -.31, .31, .92):
            z = max(front(x, ym), fz - .12 - .1 * abs(x)); d = np.array([x * .3, 0, 1]); m = rbox((x, ym, z + .14), (.54, .98, .36), .09, np.eye(len(NAMES))[NAMES.index('Abdomen')] * .5 + np.eye(len(NAMES))[NAMES.index('Torso')] * .5, rot=frame(d)); b.add(m, patch('pouch')(m['uv']), 'gear')
        yc = y0 + 2.; m = rbox((.45, yc + .1, fz + .1), (.62, .5, .26), .08, 'Chest', rot=frame((0, .06, 1))); b.add(m, patch('pouch')(m['uv']), 'gear'); m = rbox((-.72, yc + .1, fz + .1), (.34, .8, .3), .1, 'Chest', rot=frame((-.1, .06, 1))); b.add(m, patch('hard')(m['uv']), 'hard')
        m = rbox((-.8, yc + .85, fz + .08), (.05, .9, .05), .024, 'Chest'); b.add(m, patch('hard')(m['uv']), 'hard')
    if o.get('pack'):
            yb = (y0 + y1) / 2 + .15; z = front(0, yb, True); S = o['pack']; m = rbox((0, yb, z - .5 * S), (2.5 * S, 3.5 * S, 1.15 * S), .42 * S, 'Chest', seg=4); b.add(m, patch('cloth')(m['uv']), 'gear')
            for x, yy, sz in ((0, yb - .55 * S, (1.7, 1.5, .55)), (0, yb + .95 * S, (1.8, .75, .4))): m = rbox((x, yy, z - 1.16 * S), tuple(np.array(sz) * S), .2 * S, 'Chest'); b.add(m, patch('pouch')(m['uv']), 'gear')
            for x in (-1, 1): m = rbox((x * 1.3 * S, yb - .6 * S, z - .5 * S), (.45 * S, 1.5 * S, .75 * S), .18 * S, 'Chest'); b.add(m, patch('pouch')(m['uv']), 'gear')
            for sd in (-1, 1): # shoulder straps: a ribbon over the shoulder, down the chest and under the arm
                near = sv[np.abs(sv[:, 0] - sd * .8) < .22]; tp = near[near[:, 1].argmax()]; g = lambda x, y, bk: front(sd * x, y, bk) + (-.1 if bk else .1)
                path = [(.8, yb + S, g(.8, yb + S, True)), (.8, tp[1] - .45, g(.8, tp[1] - .45, True) - .04), (.8, tp[1] + .1, tp[2] - .3), (.8, tp[1] + .13, tp[2] + .1), (.82, tp[1] - .4, g(.82, tp[1] - .4, False) + .04), (.88, yb + .5, g(.88, yb + .5, False)), (1., yb - .2, g(1., yb - .2, False)), (1.3, yb - .8, g(1.3, yb - .8, False) - .05)]
                q = np.array([(sd * x, y, z) for x, y, z in path]); t = np.linspace(0, len(q) - 1, 40); i = np.clip(t.astype(int), 0, len(q) - 2); f = (t - i)[:, None]; gt = lambda k: q[np.clip(k, 0, len(q) - 1)]; p0, p1, p2, p3 = gt(i - 1), gt(i), gt(i + 1), gt(i + 2)
                c = .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3); d = np.gradient(c, axis=0); side = np.cross(d, c - np.array([sd * .4, tp[1] - 1.2, tp[2]])); side /= np.linalg.norm(side, axis=1, keepdims=True); n = np.cross(side, d); n /= np.linalg.norm(n, axis=1, keepdims=True); V = np.concatenate([c + side * .24 + n * .05, c - side * .24 + n * .05, c - side * .24 - n * .05, c + side * .24 - n * .05]); m = len(c)
                Q = [[k * m + j, k * m + j + 1, (k + 1) % 4 * m + j + 1, (k + 1) % 4 * m + j] for k in range(4) for j in range(m - 1)]; w = np.zeros((len(V), len(NAMES))); w[:, NAMES.index('Chest')] = 1; uv = np.concatenate([np.stack([np.linspace(0, 1, m), np.full(m, .97 if k in (0, 3) else .85)], 1) for k in range(4)]); b.add(dict(v=V, w=w, f=Q, u=Q, uv=uv), patch('web')(uv), 'gear')
            if o.get('roll'): m = rbox((0, yb - 2.05 * S, z - .5 * S), (2.5 * S, .85 * S, .85 * S), .42 * S, 'Torso', seg=5); b.add(m, patch('cloth')(m['uv']), 'gear')
    head = body & (W('Head') > .6); earx = np.quantile(mx[head & (np.abs(v[:, 1] - brow + .25) < .35)], .97)
    hx = lambda q: np.stack([np.abs(((np.arctan2(q[:, 0], q[:, 2] - hd[2]) / np.pi) % 2) - 1) * .9 + .05, (q[:, 1] - hd[1]) / (top - hd[1])], 1); head = body & (W('Head') > .6); ear = np.abs(v[:, 0]) > np.quantile(np.abs(v[head][:, 0]), .985)
    if o.get('helmet'):
        c = np.array([0, brow + .42, hd[2] + .32]); q = v - c; m = head & (v[:, 1] > brow + .26 - np.clip(-q[:, 2], -.5, .9) * .62 - np.clip(np.abs(q[:, 0]) - .3, 0, .4) * 0.2); s = shell(h, m, .34, hx, .16, 6); b.add(s, patch('cloth')(s['uv']), 'hard')
        z = s['v'][:, 2].max(); yf = brow + .72; m = rbox((0, yf + .12, z - .1), (.42, .42, .14), .05, 'Head', rot=frame((0, .35, 1))); b.add(m, patch('hard')(m['uv']), 'hard')
        for x in (-1, 1): X = np.abs(s['v'][:, 0]).max(); m = rbox((x * (X + .02), brow + .55, hd[2] + .3), (.12, .2, 1.05), .05, 'Head'); b.add(m, patch('hard')(m['uv']), 'hard'); m = rbox((x * (earx - .02), brow - .3, hd[2] + .18), (.26, .74, .62), .14, 'Head', seg=4); b.add(m, patch('hard')(m['uv']), 'hard')
    if o.get('cap'):
        m = head & (v[:, 1] > brow + .36 + np.clip(hd[2] + .3 - v[:, 2], -1, 1) * -.22); s = shell(h, m, .17, hx, .1, 5); b.add(s, patch('cloth')(s['uv']), 'gear'); zf = s['v'][:, 2].max(); cx = np.linspace(-1, 1, 13); V = []; Fq = []; yb = s['v'][:len(s['v']) // 2][s['v'][:len(s['v']) // 2][:, 2] > zf - .1][:, 1].min() + .06
        for lay, dy in ((0, 0), (1, -.05)):
            for i, r in enumerate(np.linspace(0, 1, 6)):
                for x in cx: V.append((x * (.66 + .08 * r), yb + dy - .15 * r - .2 * x * x * (.4 + .6 * r), zf - .06 - .42 * x * x + r * .78 * np.sqrt(max(0, 1 - (x * .93) ** 2)) ))
        n = 13
        for i in range(5):
            for j in range(12): q = [i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1]; Fq += [q, [k + 78 for k in q[::-1]]]
        for j in range(12): Fq.append([5 * n + j, 5 * n + j + 78, 5 * n + j + 79, 5 * n + j + 1])
        V = np.array(V); w = np.zeros((len(V), len(NAMES))); w[:, NAMES.index('Head')] = 1; uv = np.stack([V[:, 0] * .5 + .5, (V[:, 2] - zf + .6) / 1.4], 1); b.add(dict(v=V, w=w, f=Fq, u=Fq, uv=uv), patch('cloth')(uv), 'gear')
    if o.get('mask'):
        nose = J['eye.L____head'][1] - .32; m = body & (W('Head', 'Neck') > .5) & (v[:, 1] < nose - np.clip(hd[2] + .75 - v[:, 2], 0, 2) * .1) & (v[:, 1] > J['neck02____head'][1] - .15) & (v[:, 2] > hd[2] - .9) ; mouth = (np.abs(v[:, 0]) < .35) & (v[:, 2] < hd[2] + .8) & (v[:, 1] > hd[1] - .5) & (v[:, 1] < hd[1] + .8); s = shell(h, m & ~(mouth & (W('Head') > .9) & (np.abs(v[:, 0]) < .3)), .1, lambda q: np.stack([np.clip(q[:, 0] / 1.8 + .5, 0, 1), np.clip((q[:, 1] - hd[1] + 1.2) / 2.2, 0, 1)], 1), .05, 7); b.add(s, patch('cloth')(s['uv']), 'gear')
    if o.get('pads'):
        for sd in 'LR':
            k = J[f'lowerleg01.{sd}____head']; m = body & (W(f'UpperLeg{sd}', f'LowerLeg{sd}') > .6) & (np.abs(v[:, 1] - k[1]) < .85) & (v[:, 2] > k[2] + .1); s = shell(h, m, .46, lambda q: np.stack([(q[:, 0] - k[0]) / 1.4 + .5, (q[:, 1] - k[1]) / 1.8 + .5], 1), .16, 4); b.add(s, patch('hard')(s['uv']), 'hard')
    if o.get('holster'):
        k = (J['upperleg01.R____head'] * .55 + J['lowerleg01.R____head'] * .45); m = rbox((k[0] - .95, k[1] + .3, k[2] + .1), (.3, 1.35, .72), .1, 'UpperLegR'); b.add(m, patch('hard')(m['uv']), 'hard'); m = rbox((k[0] - .98, k[1] + 1.02, k[2] - .08), (.2, .42, .3), .07, 'UpperLegR', rot=frame((0, .3, 1))); b.add(m, patch('hard')(m['uv']), 'hard')
        m = body & (W('UpperLegR') > .7) & (np.abs(v[:, 1] - k[1] - .1) < .22); s = shell(h, m, .24, lambda q: cyl(q, k[1] - .3, k[1] + .5), .06, 2); b.add(s, patch('web')(s['uv']), 'gear')
    write(name, h, b, at)

# ---------------------------------------------------------------- the four people
def recolour(top, legs, split=None, pattern=None, jacket=None):
    """keep the folds and stitches of the photo and change the colours; jeans are found by their blue, or by `split`"""
    def f(A, L):
        n = A.shape[0]; y, x = np.mgrid[0:n, 0:n] / n; leg = split(x, y) if split else img(A[..., 2] - A[..., 0] - .02 > .04).filter(ImageFilter.MaxFilter(9)); leg = np.asarray(leg, float) > 0; w = (1 + weave(n, 4) * .1)[..., None]
        t = pattern(n) if pattern else np.zeros((n, n, 3)) + rgb(top); up = t * (1 + noise(n, 6, 5, 31) * .5)[..., None] * w
        if jacket is not None: j = np.asarray(img(A[..., 1] - A[..., 0] > -.012).filter(ImageFilter.MedianFilter(9)), float)[..., None] / 255; g = L / np.median(L[(j[..., 0] > .5) & ~leg & (L > .1)]); up = up * (1 - j) + rgb(jacket) * np.clip(g, .3, 1.9)[..., None] * w * j
        ll = L / np.median(L[leg & (L > .06) & (L < .75)]); return np.where(leg[..., None], rgb(legs) * np.clip(ll, .35, 1.7)[..., None] * w, up)
    return f
low = lambda a: (lambda x, y: y > a)
cam = lambda cols, k, seed: lambda n: camo(n, [rgb(c) for c in cols], k, seed)
MEN = {'eyebrows/eyebrows-trans-down': .35, 'neck/neck-scale-horiz-incr': .3}
PEOPLE = {
 'rudra': dict(gender='male', race=dict(caucasian=.72, asian=.12, african=.16), muscle=.6, weight=.05, height=1.83, morphs={**MEN, 'chin/chin-width-incr': .35, 'chin/chin-prominent-incr': .3, 'cheek/l-cheek-bones-incr': .4, 'cheek/r-cheek-bones-incr': .4, 'head/head-rectangular': .3, 'nose/nose-scale-vert-incr': .2}, skin=['young_caucasian_male2', 'young_african_male'], mix=.2, tone=np.array([.9, .89, .84]), beard=.55, buzz=.6, brow='eyebrow001', hair='short02', haircol=0x3b2a20, eyes='brown', outfit='male_casualsuit05', cloth=recolour(0x17191b, 0x2c3036, jacket=0x3d4133), shoes='shoes04', shoetone=np.ones(3) * 1.5, gear=[0x2a2d26, 0x3a3f31, 0x1c1f1a], pack=.85, strap=.85, pads=1, holster=1, gloves=0x1c1e1f),
 'eagle': dict(gender='male', race=dict(caucasian=.6, asian=.15, african=.25), muscle=.5, weight=.0, height=1.81, morphs={**MEN, 'nose/nose-hump-incr': .5, 'nose/nose-scale-vert-incr': .35, 'head/head-oval': .4, 'head/head-fat-decr': .4}, skin=['young_caucasian_male', 'young_african_male'], mix=.38, tone=np.array([.88, .86, .81]), buzz=.95, brow='eyebrow010', hair=None, haircol=0x120d0a, eyes='darkbrown', outfit='male_casualsuit03', cloth=recolour(0, 0x6b5c43, pattern=cam([0x7d6c4e, 0x5d4d36, 0x94835f, 0x40372a], 9, 21)), shoes='shoes01', shoetone=np.array([.75, .8, .85]), gear=[0x6e5e42, 0x54472f, 0x857452, 0x3c3426], vest=.45, pack=.75, strap=.6, roll=1, cap=1, mask=1, gloves=0x4a3f2e, holster=1),
 'bagha': dict(gender='male', race=dict(caucasian=.7, asian=.1, african=.2), muscle=1., weight=.3, height=1.88, morphs={**MEN, 'head/head-square': .55, 'chin/chin-width-incr': .5, 'chin/chin-jaw-drop-incr': .3, 'neck/neck-scale-horiz-incr': .8, 'nose/nose-scale-horiz-incr': .3, 'forehead/forehead-trans-forward': .3}, skin=['middleage_caucasian_male', 'young_african_male'], mix=.32, tone=np.array([.88, .86, .81]), beard=1.15, buzz=.95, brow='eyebrow009', hair=None, haircol=0x0f0b09, eyes='brown', outfit='male_casualsuit06', cloth=recolour(0x2a3440, 0x4a4f55, low(.41)), shoes='shoes04', shoetone=np.ones(3) * 1.4, gear=[0x2f3740, 0x20262d, 0x444f5a], vest=.55, plate=2.3, helmet=1, pads=1, gloves=0x17191c, holster=1),
 'maya': dict(gender='female', race=dict(caucasian=.75, asian=.15, african=.1), muscle=.5, weight=.0, height=1.74, morphs={'eyes/l-eye-scale-incr': .2, 'eyes/r-eye-scale-incr': .2, 'mouth/mouth-lowerlip-volume-incr': .2, 'chin/chin-width-decr': .2}, skin=['young_caucasian_female', 'young_african_female'], mix=.14, tone=np.array([.95, .93, .88]), buzz=.9, hairline=.25, brow='eyebrow002', hair='ponytail01', haircol=0x4a2f21, eyes='brown', outfit='female_casualsuit01', cloth=recolour(0x5c2438, 0x2a2c31, lambda x, y: (y > .42) & (x < .735)), shoes='shoes04', shoetone=np.array([1.5, 1.4, 1.4]), gear=[0x2f292d, 0x40343a, 0x1f1b1e], vest=.34, plate=1.7, pack=.62, strap=.5, pads=1, gloves=0x211c1f, holster=1),
}
if __name__ == '__main__' and os.environ.get('RAW'):
    for of in sys.argv[2:]:
        g = 'female' if 'female' in of else 'male'; PEOPLE[of] = dict(PEOPLE['maya' if g == 'female' else 'rudra'], outfit=of, cloth=lambda A, L: A, vest=None, pads=0, holster=0)
if __name__ == '__main__':
    for n in sys.argv[2:] or PEOPLE: person(n, PEOPLE[n])
