"""The second generation of people: cloth that fell into its folds, brows and stubble painted hair by hair, daylight worked into every corner.

    OUT=<folder> BPY=<python with bpy> CACHE=<folder> python3 tools/people2.py <ara3d-data/assets> [shuvro|neel ...]      needs numpy pillow scipy embreex
"""
import os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
import humans as H
from humans import NAMES, rgb, img, noise, weave, lum, tex, height2normal
CACHE = os.environ.get('CACHE', '.'); H.OUT = os.environ.get('OUT', H.OUT); ONE = np.eye(len(NAMES))
H.ROUGH.update(skin=.5, cloth=.84, suit=.74, hair=.46, eye=.1, plastic=.24, lens=.07, metal=.3, leather=.46)

def raster(P, t, vals, n):
    """fills triangles (corner pixels P[t]) of an n x n picture with values per corner; NaN = nothing there"""
    o = np.full((n, n, vals.shape[-1]), np.nan)
    for a, k in zip(P, vals if vals.ndim == 3 else vals[t]):
        x0, y0 = np.maximum(np.floor(a.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(a.max(0)).astype(int) + 1, n - 1); d = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0: continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); l0 = ((a[1, 1] - a[2, 1]) * (x - a[2, 0]) + (a[2, 0] - a[1, 0]) * (y - a[2, 1])) / d; l1 = ((a[2, 1] - a[0, 1]) * (x - a[2, 0]) + (a[0, 0] - a[2, 0]) * (y - a[2, 1])) / d; l = np.stack([l0, l1, 1 - l0 - l1], -1); m = (l > -.02).all(-1); o[y[m], x[m]] = l[m] @ k
    return o
def px(uv, n): return np.stack([uv[:, 0] * n, (1 - uv[:, 1]) * n], 1)
def blur(a, r): return gaussian_filter(np.asarray(a, np.float32), r)
def smooth(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)

# ---------------------------------------------------------------- cloth
def pieces(f, n):
    par = np.arange(n)
    def fd(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for q in f:
        for i in q[1:]: par[fd(i)] = fd(q[0])
    return np.array([fd(i) for i in range(n)])
def rims(f, n):
    e = np.concatenate([[(q[i], q[(i + 1) % len(q)]) for i in range(len(q))] for q in f]); u, c = np.unique(np.sort(e, 1), axis=0, return_counts=True); r = np.zeros(n, bool); r[u[c == 1].ravel()] = True; return r
def drop(p, keep):
    f = [q for q, k in zip(p['f'], keep) if k]; u = [q for q, k in zip(p['u'], keep) if k]; used = np.unique(np.concatenate(f)); m = np.full(len(p['v']), -1); m[used] = np.arange(len(used)); return dict(p, v=p['v'][used], w=p['w'][used], f=[[int(m[i]) for i in q] for q in f], u=u)
def fall(name, h, p, pin, grow, bend=.5, sub=1):
    f4 = lambda f: np.array([list(q) + [-1] * (4 - len(q)) for q in f]); F = h.faces()[0]; F = F[(F < 13380).all(1)]; a, b = f'{CACHE}/{name}_in.npz', f'{CACHE}/{name}_out.npz'
    new = dict(v=p['v'], f=f4(p['f']), uv=p['uv'], fu=f4(p['u']), bv=h.v[:13380], bf=F, pin=pin, grow=grow, size=1024, sub=sub, bend=bend, frames=26); old = dict(np.load(a)) if os.path.exists(a) and os.path.exists(b) else {}
    if not (old and all(k in old and np.array_equal(old[k], new[k]) for k in new)): np.savez(a, **new); subprocess.run([os.environ['BPY'], os.path.join(os.path.dirname(__file__), 'cloth.py'), a, b], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    r = np.load(b); return dict(p, v=r['v']), r['n'], r['ao']
def blend(n1, n2, k=1.): a, b = n1 * 2 - 1, n2 * 2 - 1; o = np.stack([a[..., 0] + b[..., 0] * k, a[..., 1] + b[..., 1] * k, a[..., 2]], -1); return o / np.maximum(np.linalg.norm(o, axis=-1, keepdims=True), 1e-6) * .5 + .5
def edges(p, n): # distance in pixels from the border of the cut pieces, for hems and stitches
    im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); P = px(p['uv'], n)
    for q in p['u']: d.polygon([tuple(P[i]) for i in q], fill=255, outline=255)
    from scipy.ndimage import distance_transform_edt as edt
    return edt(np.asarray(im) > 0)
def island(p, n, want):
    "a mask of the cut pieces for which want(centre, size) says yes, picture coordinates from the top"
    lab = pieces(p['u'], len(p['uv'])); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); P = px(p['uv'], n); ids = np.array([lab[q[0]] for q in p['u']])
    for l in np.unique(ids):
        q = P[np.unique([i for f, k in zip(p['u'], ids) if k == l for i in f])] / n; c, z = (q.min(0) + q.max(0)) / 2, q.max(0) - q.min(0)
        if want(c, z):
            for f, k in zip(p['u'], ids):
                if k == l: a = [tuple(P[i]) for i in f]; d.polygon(a, fill=255, outline=255); d.line(a + a[:1], fill=255, width=5)
    return np.asarray(im) > 0
def around(p, n): t, u = H.tris(p['f']), H.tris_like(p['f'], p['u']); a = raster(px(p['uv'], n)[u], None, p['v'][t], n); from scipy.ndimage import distance_transform_edt as edt; i = edt(np.isnan(a[..., 0]), return_distances=False, return_indices=True); return a[tuple(i)].transpose(2, 0, 1)
def stitched(c, nh, d, y, x, at=7, dark=.72): s = np.exp(-((d - at) / 1.1) ** 2) * (((x + y) // 4) % 2); g = np.exp(-(d / 3.) ** 2); return c * (1 - s * .22 - g * (1 - dark))[..., None], nh - np.exp(-((d - at) / 1.6) ** 2) * .5

# ---------------------------------------------------------------- daylight
def daylight(b, rays=96, far=2.2):
    """how much sky each point sees, 0..1; the person stands on the ground"""
    from embreex.mesh_construction import TriangleMesh; from embreex.rtcore_scene import EmbreeScene
    P, N, I = (np.concatenate(x) for x in (b.P, b.N, b.I)); lo = P[:, 1].min(); floor = np.array([[[-40, lo, -40], [-40, lo, 40], [40, lo, 40]], [[-40, lo, -40], [40, lo, 40], [40, lo, -40]]], np.float32); sc = EmbreeScene(); TriangleMesh(sc, np.concatenate([P[I].astype(np.float32), floor]))
    r = np.random.default_rng(1); out = np.zeros(len(P)); t = np.cross(N, [[.31, .87, .39]]); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.cross(N, t)
    for k in range(rays): u, a = (k + r.random(len(P))) / rays, 2 * np.pi * ((k * .618034 + r.random(len(P)) * .1) % 1); q = np.sqrt(u); d = t * (q * np.cos(a))[:, None] + s * (q * np.sin(a))[:, None] + N * np.sqrt(1 - u)[:, None]; hit = sc.run((P + N * .035).astype(np.float32), d.astype(np.float32), query='DISTANCE'); out += np.clip(hit / far, 0, 1) ** .6
    return out / rays

# ---------------------------------------------------------------- things to wear
def glasses(h, W2, H2, y0, zoff=.0):
    """two lenses in a frame bent round the face, and the arms to the ears: list of (mesh, colour, kind)"""
    J = h.joints; e = J['eye.L____head']; v = h.v[:13380]; br = v[(np.abs(v[:, 0]) < .08) & (np.abs(v[:, 1] - e[1]) < .12)][:, 2].max(); brow = v[(np.abs(v[:, 0]) < .6) & (np.abs(v[:, 1] - e[1] - .22) < .1)][:, 2].max(); z0 = max(br, brow) + .02 + zoff; bend = lambda x: z0 - .30 * np.abs(x) ** 2.1
    out = []; n = 40; a = np.linspace(0, 2 * np.pi, n, endpoint=False); sq = lambda t, p: np.sign(t) * np.abs(t) ** p; cx = W2 + .085
    def ring(k, sd): x = cx + (W2 + k) * sq(np.cos(a), .52) * (1 + .06 * np.sin(a)); y = e[1] + y0 + (H2 + k) * sq(np.sin(a), .6) - .05 * (x - cx) * -1; return np.stack([sd * x, y, bend(x)], 1)
    for sd in (-1, 1):
        L = ring(0, sd); c = L.mean(0) + [0, 0, .035]; V = np.concatenate([L, (L + c) / 2 + [0, 0, .012], [c]]); f = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)] + [[n + i, n + (i + 1) % n, 2 * n] for i in range(n)]; f = f if sd > 0 else [q[::-1] for q in f]
        out.append((dict(v=V, f=f), 'lens', 'lens')); q = [(-.008, .018), (.028, .024), (.036, 0), (.028, -.03), (-.008, -.024)]; R = [ring(k, sd) + [0, 0, z] for k, z in q]; V = np.concatenate(R); m = len(q); f = [[j * n + i, j * n + (i + 1) % n, (j + 1) % m * n + (i + 1) % n, (j + 1) % m * n + i] for j in range(m) for i in range(n)]; out.append((dict(v=V, f=f if sd < 0 else [q[::-1] for q in f]), 'black', 'plastic'))
        x1 = 2 * W2 + .12; a0 = np.array([sd * x1, e[1] + y0 + H2 * .55, bend(x1) + .02]); ear = np.quantile(np.abs(v[(np.abs(v[:, 1] - e[1]) < .2) & (np.abs(v[:, 2] - J['head____head'][2] - .35) < .25)][:, 0]), .9); a1 = np.array([sd * (ear + .03), e[1] + .12, J['head____head'][2] + .3]); a2 = a1 + [0, -.28, -.3]
        for s, t in ((a0, a1), (a1, a2)): d = t - s; l = np.linalg.norm(d); out.append((H.rbox((s + t) / 2, (.035, .085, l + .03), .016, 'Head', rot=H.frame(d)), 'black', 'plastic'))
    out.append((H.rbox((0, e[1] + y0 + H2 * .45, bend(0) + .015), (.2, .045, .045), .02, 'Head'), 'black', 'plastic')); return out
def tube(c, r, n=8, closed=True):
    m = len(c); d = np.roll(c, -1, 0) - np.roll(c, 1, 0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.cross(d, [0, 1, 0]); s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-6); u = np.cross(s, d); a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = np.concatenate([c + (s * np.cos(t) + u * np.sin(t)) * r for t in a]); return dict(v=V, f=[[j * m + i, j * m + (i + 1) % m, (j + 1) % n * m + (i + 1) % m, (j + 1) % n * m + i] for j in range(n) for i in range(m if closed else m - 1)])
def collar(p, high, flare):
    """a collar that stands on the neck line of a top"""
    E = {}; v = p['v']
    for q in p['f']:
        for i in range(len(q)): e = (q[i], q[(i + 1) % len(q)]); E[tuple(sorted(e))] = E.get(tuple(sorted(e)), 0) + 1
    top = v[:, 1].max(); ids = np.unique([i for e, c in E.items() if c == 1 for i in e if v[i, 1] > top - 1.1 and abs(v[i, 0]) < 1.25]); c = v[ids].mean(0); a = np.arctan2(v[ids][:, 0] - c[0], v[ids][:, 2] - c[2]); o = np.argsort(a); T = np.linspace(-np.pi, np.pi, 65)[:-1]; g = np.stack([np.interp(T, a[o], v[ids][o][:, k], period=2 * np.pi) for k in range(3)], 1)
    for _ in range(3): g = (np.roll(g, 1, 0) + g * 2 + np.roll(g, -1, 0)) / 4
    out = (g - c) * [1, 0, 1]; out /= np.linalg.norm(out, axis=1, keepdims=True); hi = high * (1 - .62 * np.exp(-(T / .42) ** 2)); rows = [g - out * .05 - [0, .12, 0]] + [g + out * flare * t ** 1.6 + np.outer(hi * t, [0, 1, 0]) + out * .02 for t in (.0, .33, .66, 1.)]; V = np.concatenate(rows + [r - out * .07 for r in rows[::-1]]); m = 64; n = len(rows) * 2
    F = [[j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i] for j in range(n - 1) for i in range(m)]; k = len(rows); return [(dict(v=V, f=F[:(k - 1) * m]), 'top', 'cloth'), (dict(v=V, f=F[(k - 1) * m:k * m]), 'trim', 'cloth'), (dict(v=V, f=F[k * m:]), 'lining', 'cloth')]

SLOT = 32 # plain colours live in little squares
def person(name, o):
    h = H.Human('male', o['race'], o['muscle'], o['weight'], o['height'], o['morphs']); at = H.Atlas(); b = H.Build(); v, J = h.v, h.joints; WG = lambda *n: sum(h.w[:, NAMES.index(x)] for x in n); F, FU, UV = h.faces(); body = (F < 13380).all(1); n = 2048
    e = J['eye.L____head']; hd = J['head____head']
    # --- skin: the photo, then brows, scalp and stubble put on by their place on the face
    sk = [np.asarray(tex(f'skin_{s}.jpg').convert('RGB').resize((n, n)), float) / 255 for s, _ in o['skin']]; skin = sum(a * w for a, (_, w) in zip(sk, o['skin'])) * o['tone']; g = skin.mean(2, keepdims=True); skin = g + (skin - g) * o.get('sat', .85)
    hf = body & (WG('Head', 'Neck')[F] > .5).all(1); t = H.tris(F[hf]); tu = H.tris_like(F[hf], FU[hf]); pos = raster(px(UV, n)[tu], None, v[t], n); X, Y, Z = np.nan_to_num(pos, nan=-99).transpose(2, 0, 1); on = ~np.isnan(pos[..., 0]); ys, xs = np.where(on & (Z > hd[2] + .5)); tree = cKDTree(pos[ys, xs])
    br = h.proxy(f'eyebrows_{o["brow"]}'); m = 700; ba = np.asarray(tex(f'eyebrows_{o["brow"]}.png').convert('RGBA').resize((m, m), Image.LANCZOS), float)[..., 3] / 255; bt, btu = H.tris(br['f']), H.tris_like(br['f'], br['u']); bp = raster(px(br['uv'], m)[btu], None, br['v'][bt], m); ok = ~np.isnan(bp[..., 0]) & (ba > .08); q = bp[ok] + [0, o.get('browy', 0), 0]; _, i = tree.query(q); hair = np.zeros((n, n)); cnt = np.zeros((n, n)); np.add.at(hair, (ys[i], xs[i]), ba[ok]); np.add.at(cnt, (ys[i], xs[i]), 1); hair = blur(hair, .7) / np.maximum(blur(cnt, .7), .25); hair = np.clip(hair * o.get('browk', 1.), 0, .93)
    skin = skin * (1 - hair[..., None]) + rgb(o['browcol']) * hair[..., None]
    fine = np.random.default_rng(3).random((n, n)); streak = blur(fine, .6); streak = (streak - streak.mean()) / streak.std(); strands = np.clip(.62 + streak * .33, 0, 1)
    line = e[1] + .62 + o.get('hairline', 0) - .10 * np.abs(X) ** 2; back = smooth(hd[2] + .75, hd[2] + .35, Z); scalp = np.where(on, np.maximum(smooth(line - .06, line + .14, Y + noise(n, 256, 2, 3) * .1), back * smooth(e[1] - .55, e[1] - .2, Y)), 0); ear = (np.abs(X) > .7) & (Y < e[1] + .3) & (Z > hd[2] - .35); scalp *= ~ear; scalp = blur(scalp, 3) * (.72 + .28 * strands) * o.get('scalp', .9); skin = skin * (1 - scalp[..., None]) + rgb(o['haircol']) * .55 * scalp[..., None]
    if o.get('stubble'):
        lip = e[1] - .98; jaw = np.where(on, smooth(lip + .36, lip + .02, Y - np.clip(np.abs(X) - .35, 0, 1) * .75) * smooth(hd[1] - .35, hd[1] + .05, Y + Z * .0) * smooth(hd[2] + .15, hd[2] + .5, Z), 0); mouth = np.exp(-((X / .34) ** 2 + ((Y - lip) / .11) ** 2) ** 2) * (Z > hd[2] + .9); a = blur(jaw * (1 - mouth), 5) * o['stubble'] * np.clip(.5 + streak * .4, 0, 1); skin = skin * (1 - a[..., None]) + rgb(o['browcol']) * 1.25 * a[..., None]
    warm = np.exp(-(((np.abs(X) - .52) / .3) ** 2 + ((Y - e[1] + .52) / .28) ** 2)) * on * .5 + np.exp(-((X / .2) ** 2 + ((Y - e[1] + .5) / .16) ** 2)) * on * .5; skin = skin * (1 + blur(warm, 6)[..., None] * np.array([.05, -.07, -.06])) # blood under cheeks and nose
    L = skin.mean(2); hp = L - blur(L, 4); pores = blur(np.random.default_rng(8).random((n, n)), 1.1); pores = (pores - pores.mean()) / pores.std(); sn = img(height2normal(hp * 7 * (1 - scalp) + pores * .045 + hair * .8 + scalp * streak * .25, 1.))
    if o.get('gloves'):
        w = WG(*[f'{k}{s}' for k in ('Wrist',) for s in 'LR']); fing = sum(WG(*[f'{k}{j}{s}' for k in ('Index', 'Middle', 'Ring', 'Pinky') for s in 'LR']) * a for j, a in ((1, 1.), (2, .9), (3, 0), (4, 0))); th = WG('Thumb1L', 'Thumb1R'); gl = np.clip(H.paint(h, np.clip(w + fing + th, 0, 1)) * 3 - 1.0, 0, 1)[..., None]; cut = np.clip(1 - np.abs(gl - .5) * 2, 0, 1); lea = rgb(o['gloves']) * (1 + noise(n, 64, 3, 6) * .5 + hp * 4)[..., None]; skin = skin * (1 - gl) + lea * gl; skin *= 1 - cut * .45
    skin = img(skin); at.put('head', skin, (1024, 0, 768, 1296), (.61, .165, 1, .845), sn); at.put('arms', skin, (1024, 1296, 1024, 352), (0, 0, 1, .345), sn); at.put('hands', skin, (1024, 1648, 640, 236), (.34, .822, .82, 1.), sn)
    # --- clothes
    cl = h.proxy(f'outfit_{o["outfit"]}'); hide = np.zeros(len(v), bool); hide[cl['hide']] = True
    if o.get('sleeveless'): c = np.array([cl['uv'][q].mean(0) for q in cl['u']]); lab = pieces(cl['f'], len(cl['v'])); isleg = lab[[q[0] for q in cl['f']]] == lab[cl['v'][:, 1].argmin()]; cl = drop(cl, isleg | (c[:, 0] < .7)); hide &= ~(WG('UpperArmL', 'UpperArmR', 'LowerArmL', 'LowerArmR') > .02)
    if o.get('sleeveless'): cl = drop(cl, [cl['v'][q][:, 1].max() < .75 or not l for q, l in zip(cl['f'], (lambda k: k[[q[0] for q in cl['f']]] == k[cl['v'][:, 1].argmin()])(pieces(cl['f'], len(cl['v']))))])
    pin, grow = o['pins'](h, cl, pieces(cl['f'], len(cl['v'])), rims(cl['f'], len(cl['v']))); cl, cn, cao = fall(name, h, cl, pin, grow, o.get('bend', .5)); cl = o['after'](h, cl) if o.get('after') else cl; col, bump = o['cloth'](cl, 1024, tex(f'outfit_{o["outfit"]}.jpg')); base = np.asarray(img(height2normal(bump, 1.)), float) / 255; cav = np.where(cao > 0, .55 + .45 * np.clip(cao, 0, 1), 1)
    at.put('outfit', img(np.asarray(img(col), float) / 255 * cav[..., None]), (0, 0, 1024, 1024), nrm=img(blend(np.where(cao[..., None] > 0, cn, [.5, .5, 1]), base)))
    sh = tex(f'outfit_{o["shoes"]}.jpg').convert('RGB'); a = np.asarray(sh, float) / 255; s1 = o['shoe'](a); at.put('shoes', img(s1), (0, 1024, 512, 512), nrm=img(height2normal(lum(sh) * 5, 1.))); shoes = h.proxy(f'shoes_{o["shoes"]}'); hide[shoes['hide']] = True
    hi = np.asarray(tex(f'hair_{o["hair"]}.png').convert('RGBA').resize((1024, 1024), Image.LANCZOS), float) / 255; l = hi[..., :3].mean(2); l = l / max(np.median(l[hi[..., 3] > .5]), .03); l = np.clip(.45 + .55 * l, .25, 2.) if o.get('hairflat') else np.clip(l, .2, 2.4) ** .8; c = rgb(o['haircol']) * l[..., None]; c = c + (rgb(o['hairtip']) - c) * smooth(1.1, 2., l)[..., None] * .6; at.put('hair', img(np.concatenate([c, hi[..., 3:]], 2)), (512, 1024, 512, 512), nrm=img(height2normal(l * 3.5, 1.)))
    ey = np.asarray(tex(f'eyes_{o["eyes"]}.png').convert('RGB'), float) / 255; ey = ey * np.array([.8, .77, .75]); at.put('eyes', img(ey), (1792, 0, 256, 256)); la = np.asarray(tex('eyelashes_eyelashes02.png').convert('RGBA').resize((1024, 1024)), float) / 255; la[..., :3] = [.05, .035, .03]; la[..., 3] = np.clip(la[..., 3] * 1.1, 0, 1); H.clean(la, 1.); at.put('lash', img(la), (1792, 256, 256, 256))
    sheet = Image.new('RGB', (512, 512)); cols = list(o['plain'].items()); sq = {}
    for i, (k, c) in enumerate(cols): x, y = i % 8 * 64, i // 8 * 64; w = 1 + weave(64, 4) * .16 if k not in ('lens', 'black', 'metal') else np.ones((64, 64)); sheet.paste(img(np.ones((64, 64, 3)) * rgb(c) * w[..., None]), (x, y)); sq[k] = ((x + 32) / 512, 1 - (y + 32) / 512)
    at.put('plain', sheet, (0, 1536, 512, 512))
    def plain(m, colour, kind, bone='Head'):
        w = m.get('w'); w = np.repeat(ONE[[NAMES.index(bone)]], len(m['v']), 0) if w is None else w; p = m['v']; q = np.array(sq[colour]) + (np.stack([p[:, 0] + p[:, 2], p[:, 1]], 1) * .25 % .1 - .05 if kind == 'cloth' else 0); q = np.zeros((len(p), 2)) + q; b.add(dict(v=p, w=w, f=m['f'], u=m['f']), at.uv('plain', q), kind)
    # --- body, only what shows
    low = WG('Body', 'Hips', 'UpperLegL', 'UpperLegR', 'LowerLegL', 'LowerLegR', 'FootL', 'FootR', 'PTL', 'PTR') > .5; ok = body & (hide[F].sum(1) < 2) & ~low[F].any(1); F1, U1 = F[ok], FU[ok]; c = UV[U1].mean(1); y = 1 - c[:, 1]; reg = dict(head=(c[:, 0] > .612) & (y > .167) & (y < .826), hands=(y > .826) & (c[:, 0] > .342) & (c[:, 0] < .818), arms=(y < .343) & (c[:, 0] < .612)); seen = np.zeros(len(F1), bool)
    for k in ('head', 'hands', 'arms'):
        m = reg[k] & ~seen; seen |= m
        if m.any(): b.add(dict(v=v, w=h.w, f=[list(q) for q in F1[m]], u=[list(q) for q in U1[m]]), at.uv(k, UV), 'skin')
    lash = h.proxy('eyelashes_eyelashes02'); top = [lash['v'][q][:, 1].mean() > e[1] - .02 for q in lash['f']]; lash = drop(lash, top); _, i = cKDTree(v[:13380]).query(lash['v']); lash = dict(lash, v=v[i] + (lash['v'] - v[i]) * .5); hr = h.proxy(f'hair_{o["hair"]}'); hr = o['style'](h, hr) if o.get('style') else hr
    for p, slot, kind in ((cl, 'outfit', o.get('kind', 'cloth')), (shoes, 'shoes', 'leather'), (h.proxy('eyes_low-poly'), 'eyes', 'eye'), (lash, 'lash', 'hair'), (hr, 'hair', 'hair')): b.add(p, at.uv(slot, p['uv']), kind)
    for m, c, kind, *bone in o['extras'](h, cl): plain(m, c, kind, *bone)
    b.ao = daylight(b); H.write(name, h, b, at)

# ---------------------------------------------------------------- the two
def suit_pins(h, p, lab, rim):
    v = p['v']; x, y = np.abs(v[:, 0]), v[:, 1]; leg = lab == lab[y.argmin()]; coat = ~leg; wr = h.joints['wrist.L____head']; d = np.linalg.norm(np.stack([x, y, v[:, 2]], 1) - wr, axis=1); uv = np.zeros((len(v), 2)); 
    for q, u in zip(p['f'], p['u']): uv[q] = p['uv'][u]
    shirt = (uv[:, 0] > .33) & (uv[:, 0] < .5) & (uv[:, 1] > .8); pin = np.where(coat, np.maximum(smooth(4.9, 5.4, y) * (x < 1.75), smooth(1.0, .55, d)), np.maximum(smooth(.2, .7, y), .5)); front = coat & (x < .5) & (v[:, 2] > .4); pin[front] = np.maximum(pin[front], .55); pin[coat & rim] = np.maximum(pin[coat & rim], .7); pin[shirt] = 1; pin[leg & rim] = 1; return pin, .018
def suit(p, n, photo):
    y, x = np.mgrid[0:n, 0:n] / n; L = lum(photo.resize((n, n))); shirt = island(p, n, lambda c, z: (.32 < c[0] < .5 and c[1] < .12) or (.31 < c[0] < .4 and z[0] < .07) or (c[1] < .1 and c[0] < .33 and z[1] < .12)); tie = shirt & (L < .62) & (x > .355) & (x < .42) & (y > .07); btn = (x > .88) & (y > .23) & (y < .4) & (L < .27) & (y < .5); w = weave(n, 4); g = np.clip(L / np.median(L[(~shirt)]), .75, 1.2)
    c = np.zeros((n, n, 3)) + rgb(0xdedad2); c *= (1 + w * .035 + noise(n, 8, 4, 2) * .05)[..., None] * (.6 + .4 * g)[..., None]; h = w * .10; d = edges(p, n); yy, xx = np.mgrid[0:n, 0:n]; c, h = stitched(c, h, d, yy, xx, 6, .8)
    c[shirt] = (rgb(0x15161a) * (1 + w * .2)[..., None])[shirt]; c[tie] = (rgb(0x0e3b3d) * (1 + weave(n, 6) * .35)[..., None])[tie]; c[btn] = rgb(0x2a2523); return c, h
def suit_extras(h, p):
    out = glasses(h, .27, .165, -.02); J = h.joints
    w = J['wrist.L____head']; d = J['wrist.L____head'] - J['lowerarm01.L____head']; d /= np.linalg.norm(d); m = H.rbox((0, 0, 0), (.44, .44, .10), .05, 'LowerArmL', rot=np.eye(3)); return out

def neel_pins(h, p, lab, rim):
    v = p['v']; x, y = np.abs(v[:, 0]), v[:, 1]; leg = lab == lab[y.argmin()]; top = ~leg; pin = np.where(top, smooth(5.0, 5.5, y), smooth(.1, .5, y)); arm = top & rim & (y > 2.5); pin[arm] = np.maximum(pin[arm], .8); pin[top & rim & (y < 1)] = .5; pin[leg & rim] = 1; return pin, .03
def neel_cloth(p, n, photo):
    y, x = np.mgrid[0:n, 0:n] / n; L = lum(photo.resize((n, n))); leg = y > .405; w = weave(n, 4); d = edges(p, n); yy, xx = np.mgrid[0:n, 0:n]; g = L / np.median(L[leg & (d > 0)]); k = noise(n, 6, 4, 4)
    c = rgb(0x15171c) * np.clip(.55 + .45 * g, .5, 1.5)[..., None] * (1 + w * .22 + k * .3)[..., None]; h = np.where(leg, L * 1.6 + w * .1, w * .12); t = np.zeros((n, n, 3)) + rgb(0x1746a8)
    X, Y, Z = around(p, n); a = np.arctan2(X, Z); line = 3.1 + np.sin(a - .5) * .75 + np.sin(a * 5) * .10 # the river runs round the body
    for off, th, col in ((0, .55, 0x27b7c4), (.64, .13, 0xe9eef0), (.84, .11, 0xf2762e)): t[(Y < line - off) & (Y > line - off - th)] = rgb(col)
    t[Y < line - 1.02] = rgb(0x0f2347)
    t *= (1 + w * .1 + k * .14)[..., None]; c = np.where(leg[..., None], c, t); return stitched(c, h, d, yy, xx, 6, .6)
def neel_after(h, p): # the top hangs over the trousers, never through them
    v = p['v'].copy(); lab = pieces(p['f'], len(v)); leg = lab == lab[v[:, 1].argmin()]; N = H.normals(v, H.tris(p['f'])); k = smooth(-.6, .1, v[:, 1]) * leg; v -= N * (k * .16)[:, None]; k = smooth(1.1, .2, v[:, 1]) * ~leg; return dict(p, v=v + N * (k * .10)[:, None])
def neel_extras(h, p):
    J = h.joints; out = collar(p, .42, .13); out = [(m, c, k, 'Chest') for m, c, k in out]; body = np.arange(len(h.v)) < 13380; v = h.v; W = lambda *n: sum(h.w[:, NAMES.index(x)] for x in n); z2 = lambda q: np.zeros((len(q), 2))
    for s, bone, a, r, half, off, col, kind in (('L', 'LowerArm', 'wrist', .16, .17, .09, 'blue', 'cloth'), ('R', 'LowerArm', 'wrist', .16, .17, .09, 'blue', 'cloth'), ('R', 'UpperArm', 'mid', 0, .2, .07, 'black', 'leather')):
        A, B = J[f'upperarm01.{s}____head'], J[f'lowerarm01.{s}____head']; C = J[f'wrist.{s}____head']; ax, c = ((C - B), C) if a == 'wrist' else ((B - A), (A + B) / 2); ax = ax / np.linalg.norm(ax); c = c - ax * r; m = body & (W(f'{bone}{s}', f'Wrist{s}') > .5) & (np.abs((v - c) @ ax) < half); g = H.shell(h, m, off, z2, .05, 2); out.append((dict(v=g['v'], w=g['w'], f=g['f']), col, kind))
    return out
def quiff(up, fwd):
    def f(h, p): v = p['v'].copy(); hd = h.joints['head____head']; e = h.joints['eye.L____head']; k = smooth(e[1] + .6, e[1] + 1.3, v[:, 1]) * smooth(hd[2] - .6, hd[2] + 1., v[:, 2]); v[:, 1] += k * up; v[:, 2] += k * fwd; return dict(p, v=v)
    return f
def man(**x): # a grown man's face and frame
    d = {'hip/hip-scale-horiz-decr': .55, 'buttocks/buttocks-volume-decr': .5, 'torso/torso-vshape-incr': .35, 'chin/chin-width-incr': .4, 'chin/chin-height-incr': .3, 'chin/chin-prominent-incr': .35, 'chin/chin-bones-incr': .4, 'neck/neck-scale-horiz-incr': .55, 'neck/neck-scale-depth-incr': .3, 'mouth/mouth-lowerlip-volume-decr': .5, 'mouth/mouth-upperlip-volume-decr': .55, 'mouth/mouth-lowerlip-height-decr': .3, 'mouth/mouth-upperlip-height-decr': .35, 'mouth/mouth-scale-horiz-incr': .2, 'forehead/forehead-nubian-decr': .2, 'nose/nose-hump-incr': .2, 'nose/nose-width2-incr': .2, 'nose/nose-scale-vert-incr': .25, 'eyebrows/eyebrows-trans-down': .5, 'eyebrows/eyebrows-angle-up': .3, 'eyebrows/eyebrows-trans-forward': .4, 'head/head-age-incr': .12}
    for k, w in {'cheek/{}-cheek-bones-incr': .5, 'cheek/{}-cheek-volume-decr': .5, 'eyes/{}-eye-height2-decr': .35, 'eyes/{}-eye-scale-decr': .1, 'armslegs/{}-upperleg-fat-decr': .4}.items():
        for s in 'lr': d[k.format(s)] = w
    return {**d, **{k.replace('__', '/').replace('_', '-'): w for k, w in x.items()}}
PEOPLE = {
 'shuvro': dict(race=dict(caucasian=.55, asian=.3, african=.15), muscle=.5, weight=.0, height=1.83, morphs=man(head__head_rectangular=.35), skin=[('young_caucasian_male2', .62), ('young_asian_male', .2), ('young_african_male', .18)], tone=np.array([.98, .96, .92]), brow='eyebrow010', browcol=0x1c1410, haircol=0x2b1d15, hairtip=0x6b4a33, hair='short01', stubble=.75, eyes='brown', outfit='male_elegantsuit01', kind='suit', cloth=suit, pins=suit_pins, bend=4., shoes='shoes04', shoe=lambda a: np.clip(.5 + a * 1.3, 0, 1) * rgb(0xe3ddd0) * .95, plain=dict(black=0x0c0c0e, lens=0x08090b, metal=0xb9b2a0), extras=suit_extras, style=quiff(.18, .1)),
 'neel': dict(race=dict(caucasian=.6, asian=.25, african=.15), muscle=.72, weight=.0, height=1.81, morphs=man(head__head_oval=.25, chin__chin_width_incr=.2, mouth__mouth_angles_up=.3), skin=[('young_caucasian_male', .6), ('young_asian_male', .15), ('young_african_male', .25)], tone=np.array([.98, .95, .9]), brow='eyebrow009', browk=.9, browcol=0x15182a, haircol=0x1c46b0, hairtip=0x6fb0ff, hair='culturalibre_hair_02', eyes='brown', stubble=.35, outfit='male_casualsuit02', sleeveless=1, cloth=neel_cloth, pins=neel_pins, shoes='shoes06', shoe=lambda a: a * (1 if True else 0) * np.where((a.mean(2) > .45)[..., None], .3, 1.1), gloves=0x17181c, plain=dict(black=0x101114, blue=0x1d55c4, top=0x1746a8, trim=0xe9eef0, lining=0xe8682a, metal=0xb0b4ba), extras=neel_extras, style=quiff(.1, .16), after=neel_after),
}
if __name__ == '__main__':
    for k in sys.argv[2:] or PEOPLE: person(k, PEOPLE[k])
