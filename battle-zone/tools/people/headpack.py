"""The head for the match: 72 photographs, one every five degrees, on one sheet, each laid exactly where the head of the 3D person is.
python headpack.py <name> <dir with cut/<name>/NNN.png and <name>_fl.npy> <humans dir> [out.webp]     (run in the directory of turnpack.py; prints the numbers for src/view/heads.js)"""
import sys, io, json, struct, os, numpy as np, cv2, re
from multiprocessing import Pool
from scipy.optimize import minimize
name, src, hum = sys.argv[1:4]; out = sys.argv[4] if len(sys.argv) > 4 else f'{hum}/{name}_head.webp'; N, COLS, CW, CH, WW, WH, LOW = 72, 8, 208, 220, .40, .423, .345
code = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'turnpack.py')).read().split("print('frames'")[0]; av = sys.argv; sys.argv = ['x', name, src, 'x']; g = {}; exec(code, g); sys.argv = av; pick, ax, ay, metre = g['pick'], g['ax'], g['ay'], g['metre']
b = open(f'{hum}/{name}.bin', 'rb').read(); n0 = struct.unpack_from('<I', b, 4)[0]; M = json.loads(b[8:8 + n0]); A = {a[0]: np.frombuffer(b, dict(u2='<u2', i1='i1', u1='u1')[a[1]], a[3], 8 + n0 + a[2]) for a in M['arrays']}
lo, hi = map(np.array, (M['lo'], M['hi'])); V = lo + A['position'].reshape(-1, 3) / 65535 * (hi - lo); F = A['index1'].reshape(-1, 3).astype(int); BN = [x[0] for x in M['bones']]; bone = {x[0]: np.array(x[2]) for x in M['bones']}
hw = ((A['skinIndex'].reshape(-1, 4) == BN.index('Head')) * A['skinWeight'].reshape(-1, 4)).sum(1) / 255; hv = V[hw > .6]; top = hv[:, 1].max(); C = np.array([(hv[:, 0].min() + hv[:, 0].max()) / 2, 0, (hv[:, 2].min() + hv[:, 2].max()) / 2]); C[1] = top + .03 - WH / 2; neck = bone['Neck']; chin = hv[(hv[:, 2] > C[2] + .03)][:, 1].min()
print('head', C.round(4), 'top', top.round(3), 'neck', neck.round(3), 'chin', chin.round(3)); G = 250.  # pixels a metre while looking for the place
X0, Y0, GW, GH = -.36, 1.38, 180, 140
def solid(a):
    q = np.stack([V[:, 0] * np.cos(a) + V[:, 2] * np.sin(a), V[:, 1]], 1); p = np.stack([(q[:, 0] - X0) * G, GH - (q[:, 1] - Y0) * G], 1); m = np.zeros((GH, GW), np.uint8)
    for t in F[(p[F][:, :, 1].min(1) < GH)]: cv2.fillConvexPoly(m, (p[t] * 16).round().astype(np.int32), 1, shift=4)
    return m.astype(np.float32)
def warp(im, w, h, x0, y1, k, dx, dy, s, cx, cy): # the picture, moved by (dx, dy) metres and scaled around (cx, cy), seen in a window whose upper left corner is (x0, y1), k pixels a metre
    # window pixel -> metre -> metre in the photograph -> pixel in the photograph
    sx = metre / (k * s); T = np.array([[sx, 0, ax + ((x0 + .5 / k - cx - dx) / s + cx) * metre - .5], [0, sx, ay - ((y1 - .5 / k - cy - dy) / s + cy) * metre - .5]])
    return cv2.warpAffine(im, T, (w, h), flags=cv2.INTER_AREA if 0 else cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
def one(i):
    cv2.setNumThreads(1); a = i * 2 * np.pi / N; im = cv2.imread(f'{src}/cut/{name}/{pick[i]:03d}.png', cv2.IMREAD_UNCHANGED).astype(np.float32); al = im[..., 3] / 255; cx = C[0] * np.cos(a) + C[2] * np.sin(a); m = cv2.GaussianBlur(solid(a), (0, 0), 1.5); small = cv2.GaussianBlur(al, (0, 0), metre / G * .5)
    def cost(v): p = cv2.GaussianBlur(warp(small, GW, GH, X0, Y0 + GH / G, G, v[0] / 50, v[1] / 50, 1 + v[2] / 20, cx, 1.55), (0, 0), 1.5); return np.abs(p - m).mean() * 100 + .02 * (v ** 2).sum()
    r = min((minimize(cost, [x, 0, 0], method='Powell', options=dict(maxiter=8, maxfev=260, xtol=.02, ftol=1e-3)) for x in (-1., 1.)), key=lambda r: r.fun); return i, r.x / [50, 50, 20], r.fun, cost(np.zeros(3))
def tile(z):
    i, (dx, dy, s) = z; cv2.setNumThreads(1); a = i * 2 * np.pi / N; im = cv2.imread(f'{src}/cut/{name}/{pick[i]:03d}.png', cv2.IMREAD_UNCHANGED).astype(np.float32); al = im[..., 3:] / 255; cx = C[0] * np.cos(a) + C[2] * np.sin(a); pre = np.dstack([im[..., :3] * al, al]); k = CW / WW
    big = warp(pre, CW * 2, CH * 2, cx - WW / 2, C[1] + WH / 2, k * 2, dx, dy, 1 + s, cx, 1.55); t = cv2.resize(big, (CW, CH), interpolation=cv2.INTER_AREA)
    y = (C[1] + WH / 2) - (np.arange(CH) + .5)[:, None] / k; x = cx - WW / 2 + (np.arange(CW) + .5)[None] / k; nx = neck[0] * np.cos(a) + neck[2] * np.sin(a); S = lambda v, p, q: np.clip((v - p) / (q - p), 0, 1) ** 2 * (3 - 2 * np.clip((v - p) / (q - p), 0, 1))
    half = .075 + .14 * S(y, chin - .02, chin + .035); keep = S(y, neck[1] - .045, neck[1] - .005) * (1 - S(np.abs(x - nx), half - .012, half + .012)); t = t * keep[..., None]; A_ = t[..., 3:]; rgb = np.where(A_ > .02, t[..., :3] / np.maximum(A_, .02), 0)
    # colour of the edge carried outwards, so that no dark rim shows when it is drawn small
    sure = (A_[..., 0] > .55).astype(np.uint8); _, lb = cv2.distanceTransformWithLabels(1 - sure, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); yy, xx = np.where(sure); lut = np.zeros((lb.max() + 1, 3), np.float32); lut[lb[yy, xx]] = rgb[yy, xx]; w = S(A_, .25, .7); return i, np.dstack([rgb * w + lut[lb] * (1 - w), A_ * 255])
if __name__ == '__main__':
    with Pool(4) as p:
        R = sorted(p.map(one, range(N), chunksize=3)); f = np.array([r[1] for r in R]); print('off before %.2f after %.2f' % (np.mean([r[3] for r in R]), np.mean([r[2] for r in R])), 'moves', np.abs(f).max(0).round(3)); K = np.array([.06, .24, .4, .24, .06]); f = np.stack([np.convolve(np.r_[f[-2:, j], f[:, j], f[:2, j]], K, 'valid') for j in range(3)], 1); np.save(f'{src}/{name}_place.npy', f)
        S_ = np.zeros((CH * (N // COLS), CW * COLS, 4), np.float32)
        for i, t in p.map(tile, [(i, f[i]) for i in range(N)], chunksize=3): S_[i // COLS * CH:(i // COLS + 1) * CH, i % COLS * CW:(i % COLS + 1) * CW] = t
    from PIL import Image
    Image.fromarray(cv2.cvtColor(S_.round().clip(0, 255).astype(np.uint8), cv2.COLOR_BGRA2RGBA)).save(out, 'WEBP', quality=84, alpha_quality=88, method=5, exact=True); print(out, S_.shape, os.path.getsize(out) // 1024, 'KB')
    r = C - bone['Head']; print(f"{name}: {{ at: [{', '.join('%.4f' % x for x in r)}], w: {WW}, h: {WH}, cols: {COLS}, rows: {N // COLS} }}")
