"""Trees, grass, bark, asphalt and sky for the game out of the raw pictures (made for this game with an image model).
   python -I cut.py RAWDIR OUTDIR      raw: rain mango palm plants bark lawn road sky .jpg (the plants stand on a grey chequer)"""
import sys, cv2, numpy as np
from PIL import Image
RAW, OUT = sys.argv[1:3]
load = lambda n: cv2.imread(f'{RAW}/{n}.jpg')
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def key(im):
    """the plants have colour or are dark, the chequer is light and grey"""
    f = cv2.GaussianBlur(im, (0, 0), .7).astype(np.float32); hi, lo = f.max(2), f.min(2)
    a = np.maximum(step(30, 82, hi - lo), step(206, 176, hi)); m = (a > .5).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    for k in range(1, n):
        if st[k, 4] < 60: a[lab == k] = 0
    return a
def bleed(im, a):
    """colour of the leaves under everything that is see-through, so that no light rim shows"""
    w = cv2.erode((a > .9).astype(np.float32), np.ones((3, 3))); acc, tot = im.astype(np.float32) * w[..., None], w.copy(); c, t = acc.copy(), tot.copy()
    for s in (1.5, 4, 12, 40, 130):
        b, bt = cv2.GaussianBlur(acc, (0, 0), s), cv2.GaussianBlur(tot, (0, 0), s); hole = np.clip(1 - t, 0, 1); add = np.where(bt[..., None] > 1e-5, b / np.maximum(bt, 1e-5)[..., None], 0); ok = (bt > 1e-4) * hole; c += add * ok[..., None]; t += ok
    return np.where(w[..., None] > 0, im, np.clip(c, 0, 255)).astype(np.uint8)
def boxes(a, cols, rows):
    H, W = a.shape; out = []
    m = (cv2.dilate(a, np.ones((9, 9))) > .5).astype(np.uint8); n, lab, st, ce = cv2.connectedComponentsWithStats(m); big = sorted(range(1, n), key=lambda k: -st[k, 4])[:cols * rows]
    big.sort(key=lambda k: (int(ce[k][1] / H * rows), ce[k][0])); return [(st[k, 0], st[k, 1], st[k, 2], st[k, 3], lab == k) for k in big]
def sheet(name, out, cols, rows, W, H, trim=0, green=None):
    im = load(name); a = key(im); at = np.zeros((H, W)); col = np.zeros((H, W, 3), np.uint8); cw, ch = W // cols, H // rows; P = 5; sizes = []
    for k, (x, y, w, h, lab) in enumerate(boxes(a, cols, rows)):
        al = np.where(lab, a, 0)[y:y + h, x:x + w]; c = bleed(im[y:y + h, x:x + w], al)
        if trim: h = int(h * (1 - trim)); al, c = al[:h], c[:h]
        row = np.nonzero(al[-max(3, h // 60):].max(0) > .5)[0]; mid = float(np.clip(np.median(row) if len(row) and name != 'plants' else w / 2, .3 * w, .7 * w)); nw, nh = cw - 6, ch - 4
        xs = np.interp(np.arange(nw), [0, nw / 2, nw - 1], [0, mid, w - 1]).astype(np.float32); ys = np.linspace(0, h - 1, nh).astype(np.float32); mx, my = np.meshgrid(xs, ys); k0 = max(.1, w / nw / 2.2); al, c = (cv2.remap(cv2.GaussianBlur(z, (0, 0), k0), mx, my, cv2.INTER_LINEAR) for z in (al.astype(np.float32), c)); X = (k % cols) * cw + 3; Y = (k // cols + 1) * ch - nh; sizes.append(round(w / h, 2)) # the stalk stands in the middle of the lower edge
        fill = c.reshape(-1, 3)[al.reshape(-1) > .8].mean(0); col[(k // cols) * ch:(k // cols + 1) * ch, (k % cols) * cw:(k % cols + 1) * cw] = fill; at[Y:Y + nh, X:X + nw] = al; col[Y:Y + nh, X:X + nw] = c
    if green is not None: col = grade(col, *green)
    Image.fromarray(np.dstack([col[..., ::-1], np.clip(at * 255, 0, 255).astype(np.uint8)])).save(f'{OUT}/{out}.webp', quality=82, method=6, exact=True); print(out, sizes)
def grade(im, sat, val, hue=0):
    h = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32); h[..., 0] += hue; h[..., 1] = np.clip(h[..., 1] * sat, 0, 255); h[..., 2] = np.clip(h[..., 2] * val, 0, 255); return cv2.cvtColor(h.astype(np.uint8), cv2.COLOR_HSV2BGR)
def tile(name, out, n=1024, even=60, q=80, g=None):
    """seamless: the lighting is evened out and the edges are blended with the picture shifted by one half"""
    im = cv2.resize(load(name), (n, n), interpolation=cv2.INTER_AREA).astype(np.float32); im = im / cv2.GaussianBlur(im, (0, 0), even, borderType=cv2.BORDER_REFLECT) * im.reshape(-1, 3).mean(0)
    sh = np.roll(im, (n // 2, n // 2), (0, 1)); r = np.abs(np.linspace(-1, 1, n)); d = np.maximum.outer(r, r); no = cv2.GaussianBlur(np.random.default_rng(4).standard_normal((n, n)).astype(np.float32), (0, 0), 9); no = no / no.std() * .05; w = step(.62, .86, d + no)[..., None]
    # the shifted picture has its own seams in the middle, where the first one is used
    im = np.clip(im * (1 - w) + sh * w, 0, 255).astype(np.uint8); im = grade(im, *g) if g else im; Image.fromarray(im[..., ::-1]).save(f'{OUT}/{out}.webp', quality=q, method=6)
sheet('rain', 'rain', 3, 2, 1024, 1024, trim=.13); sheet('mango', 'mango', 3, 2, 1024, 1024, trim=.08); sheet('palm', 'fronds', 5, 1, 1024, 1024, trim=.03); sheet('plants', 'plants', 4, 2, 1024, 512)
tile('bark', 'bark', even=90); tile('lawn', 'lawn', g=(.86, .82, 2)); tile('road', 'asphalt', even=120)
s = cv2.resize(load('sky'), (2048, 1024), interpolation=cv2.INTER_AREA); Image.fromarray(s[..., ::-1]).save(f'{OUT}/sky.webp', quality=78, method=6)
