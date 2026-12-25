"""python walls.py walls.jpg shops.jpg concrete.webp brick.webp OUT.webp   - the fronts as one column of 40 tiles for a texture array:
0-15 upper floors, 16-31 ground floors (8 open shops, 4 shutters, gate, door, grille, window), 32-38 bare walls in the colours of the houses, 39 brick without a window"""
import sys, numpy as np
from PIL import Image
W, G, P, B, OUT = sys.argv[1:6]; N = 256; tiles = []
for f in (W, G):
    im = Image.open(f).convert('RGB'); w = im.width / 4; e = w * .016
    for j in range(4):
        for i in range(4): tiles.append(im.crop((round(i * w + e), round(j * w + e), round((i + 1) * w - e), round((j + 1) * w - e))).resize((N, N), Image.LANCZOS))
p = np.asarray(Image.open(P).convert('RGB').resize((N, N), Image.LANCZOS)).astype(float); g = p.mean(2); g = np.clip(g / g.mean(), .6, 1.3); rng = np.random.default_rng(4)
def edge(k): # the colour of a wall is what stands along the sides of its picture
    a = np.asarray(tiles[k]).astype(float); return np.median(np.concatenate([a[:, 2:16].reshape(-1, 3), a[:, -16:-2].reshape(-1, 3)]), 0)
from PIL import ImageFilter
for k in (0, 1, 2, 3, 5, 6): # cream, green, pink, blue, white, grey; dark streaks run down from the roof
    n = Image.fromarray((rng.random((8, 64)) * 255).astype('uint8')).resize((N, N), Image.BICUBIC); s = np.asarray(n).astype(float) / 255; y = np.linspace(1, 0, N)[:, None]; dark = 1 - np.clip(s - .45, 0, 1) * (y ** 1.5) * .15
    tiles.append(Image.fromarray(np.clip(edge(k) * (g ** .8 * dark)[..., None], 0, 255).astype('uint8')))
for _ in 0, 1: tiles.append(Image.open(B).convert('RGB').resize((N, N), Image.LANCZOS))
o = Image.new('RGB', (N, N * len(tiles)))
for i, t in enumerate(tiles): o.paste(t, (0, i * N))
o.save(OUT, quality=84, method=6); print(o.size)
