"""The lobby's turning person: 72 cut-out photographs, one every five degrees, in one file.
python turnpack.py <name> <dir with cut/<name>/NNN.png and <name>_fl.npy> <out.bin>
KEYS: the frames of the clip where the turn starts, the first side, the back, the other side, and where it ends."""
import sys, io, json, struct, numpy as np
from PIL import Image
name, src, out = sys.argv[1:4]; N = 72; H = int(sys.argv[4]) if len(sys.argv) > 4 else 1100
KEYS = {'neel': (17, 65, 101, 134, 179), 'shuvro': (13, 67, 103, 140, 182)}[name]
# the front photograph (width, height, top, feet, left, right, tall) stood in a 1080 x 1920 picture, 1700 high, 110 from the top; the clip is 1072 x 1928
PW, PH, TOP, FEET, L, R, TALL = {'neel': (925, 2005, 18, 1999, 12, 913, 1.83), 'shuvro': (786, 1982, 32, 1976, 12, 774, 1.86)}[name]
s = 1700 / PH; sx, sy = s * 1072 / 1080, s * 1928 / 1920; ax = ((1080 - round(PW * s)) / 2) * 1072 / 1080 + (L + R) / 2 * sx; ay = 110 * 1928 / 1920 + FEET * sy; metre = (FEET - TOP) * sy / TALL
# how far round is he in every frame: what moves on the picture, less where the side is seen and everything runs across it faster
fl = np.convolve(np.load(f'{src}/{name}_fl.npy'), np.ones(5) / 5, 'same'); ang = np.zeros(len(fl) + 1)
for q in range(4):
    a, b = KEYS[q], KEYS[q + 1]; t = np.linspace(0, 1, b - a + 1)
    for _ in range(30): c = 1 + 1.2 * np.sin((q + t) * np.pi / 2) ** 2; v = np.maximum(fl[a - 1:b], .08) / c; u = np.concatenate([[0], np.cumsum((v[1:] + v[:-1]) / 2)]); t = u / u[-1]
    ang[a:b + 1] = (q + t) * 90
ang[KEYS[4]:] = 360; fr = np.arange(len(ang)); pick = [int(np.abs(ang[KEYS[0]:KEYS[4] + 1] - i * 360 / N).argmin()) + KEYS[0] for i in range(N)]; pick[0] = 1
print('frames', pick); k = H / ((FEET - TOP) * sy); views, blobs, at = [], [], 0
for n in pick:
    m = Image.open(f'{src}/cut/{name}/{n:03d}.png'); a = np.asarray(m)[..., 3] > 8; ys, xs = np.where(a); x0, x1, y0, y1 = max(0, xs.min() - 3), min(m.width, xs.max() + 4), max(0, ys.min() - 3), min(m.height, ys.max() + 4)
    m = m.crop((x0, y0, x1, y1)); p = np.asarray(m.convert('RGBa').resize((round(m.width * k), round(m.height * k)), Image.LANCZOS) if 0 else m.resize((round(m.width * k), round(m.height * k)), Image.LANCZOS)); b = io.BytesIO(); Image.fromarray(p).save(b, 'WEBP', quality=80, alpha_quality=85, method=6); b = b.getvalue()
    views.append([round((x0 - ax) / metre, 4), round((ay - y1) / metre, 4), round((x1 - x0) / metre, 4), round((y1 - y0) / metre, 4), at, len(b)]); blobs.append(b); at += len(b) # left, bottom, width, height in metres from the point between the feet
h = json.dumps(views, separators=(',', ':')).encode(); open(out, 'wb').write(struct.pack('<I', len(h)) + h + b''.join(blobs)); print(name, 'bytes', at, 'view', p.shape)
