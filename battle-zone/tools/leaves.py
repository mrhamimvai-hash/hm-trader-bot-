"""Leaf cluster and grass tuft from photographed leaves (Poly Haven, CC0).
python leaves.py <folder with <name>_diff_1k.jpg and <name>_alpha_1k.png> <folder with the painted textures of 0.8.4> public/tex"""
import sys, math, random
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFilter
P, OLD, OUT = sys.argv[1:4]; random.seed(11); N = 1024
def rgba(n):
    a = Image.open(f'{P}/{n}_diff_1k.jpg').convert('RGB'); m = np.asarray(Image.open(f'{P}/{n}_alpha_1k.png').convert('L').resize(a.size)) * (np.asarray(a).max(2) > 34)
    a.putalpha(Image.fromarray(m.astype('uint8')).filter(ImageFilter.MinFilter(3))); return a
def bleed(im): # colour of the leaves runs on under the clear parts, so that no dark rim shows from afar
    a = np.asarray(im).astype(float); al = a[..., 3:] / 255; acc = a[..., :3] * al; w = al.copy(); out = np.where(al > .5, a[..., :3], 0); done = al[..., 0] > .5
    for r in (2, 5, 12, 30, 80, 200):
        f = lambda x: cv2.GaussianBlur(x.astype(np.float32), (0, 0), r); k = f(w[..., 0]); c = np.dstack([f(acc[..., i]) for i in range(3)]) / np.maximum(k, 1e-6)[..., None]; new = ~done & (k > .004); out[new] = c[new]; done |= new
    return Image.fromarray(np.dstack([np.clip(out, 0, 255), a[..., 3]]).astype('uint8'), 'RGBA')
L = rgba('island_tree_01_leaves'); lv = [L.crop(b) for b in [(15, 0, 178, 470), (172, 0, 362, 400), (486, 0, 612, 380), (15, 600, 175, 1024), (178, 590, 318, 1024)]]; lv = [l.crop(l.getchannel('A').point(lambda v: 255 * (v > 90)).getbbox()) for l in lv]
S = Image.new('RGBA', (N, N)); D = ImageDraw.Draw(S); items = []
def twig(x, y, a, l, d):
    ex, ey = x + math.sin(a) * l, y - math.cos(a) * l; D.line([(x, y), ((x + ex) / 2 + 5, (y + ey) / 2), (ex, ey)], fill=(88, 74, 50, 255), width=3 + 2 * d)
    if d:
        for i in range(4): t = .35 + i * .18; twig(x + (ex - x) * t, y + (ey - y) * t, a + (1 if i % 2 else -1) * random.uniform(.5, 1.), l * random.uniform(.4, .55), d - 1)
    for i in range(7): t = .3 + .7 * i / 6; items.append((x + (ex - x) * t, y + (ey - y) * t, a + (1 if i % 2 else -1) * random.uniform(.3, 1.2) * (i < 6), random.uniform(92, 132)))
for i in range(9): twig(N / 2, N / 2, i * 6.283 / 9 + random.uniform(-.2, .2), random.uniform(270, 340), 1)
items += [(N / 2 + random.uniform(-110, 110), N / 2 + random.uniform(-110, 110), random.uniform(0, 6.283), random.uniform(105, 140)) for _ in range(46)]; random.shuffle(items)
for k, (x, y, a, l) in enumerate(items):
    sp = random.choice(lv); t = sp.resize((max(2, int(sp.width * l / sp.height)), int(l)), Image.LANCZOS); g = np.asarray(t).astype(float); g[..., :3] *= .55 + .6 * k / len(items) * random.uniform(.85, 1.1); t = Image.fromarray(np.clip(g, 0, 255).astype('uint8'), 'RGBA')
    q = Image.new('RGBA', (int(l * 2),) * 2); q.paste(t, (int(l - t.width / 2), 0)); q = q.rotate(-math.degrees(a), Image.BICUBIC); c = Image.new('RGBA', S.size); c.paste(q, (int(x - l), int(y - l))); S = Image.alpha_composite(S, c)
def tone(im, name): # as bright as the painted one the light was tuned with
    a, o = np.asarray(im).astype(float), np.asarray(Image.open(f'{OLD}/{name}.webp').convert('RGBA')).astype(float); f = lambda q: (q[q[..., 3] > 128][:, :3]).mean(0); a[..., :3] = np.clip(a[..., :3] * (.5 * f(o) / f(a) + .5 * f(o).mean() / f(a).mean()), 0, 255); return Image.fromarray(a.astype('uint8'), 'RGBA')
bleed(tone(S, 'leaves')).save(f'{OUT}/leaves.webp', quality=88, exact=True)
# grass: the same blades, but green and straw instead of red
o = Image.open(f'{OLD}/tuft.webp').convert('RGBA'); a = np.asarray(o).astype(float); r, g, b = a[..., 0], a[..., 1], a[..., 2]; red = np.clip((r - g) / 30 + .55, 0, 1)[..., None]; v = a[..., :3].max(2, keepdims=True); m = v * np.array([.80, .84, .42]); a[..., :3] = a[..., :3] * (1 - red) + m * red; sat = a[..., :3].mean(2, keepdims=True); a[..., :3] = sat + (a[..., :3] - sat) * .78
bleed(Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')).save(f'{OUT}/tuft.webp', quality=90, exact=True)
