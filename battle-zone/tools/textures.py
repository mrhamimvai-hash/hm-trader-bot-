"""Makes every colour texture in public/tex (all original, tileable). Run: python3 tools/textures.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rs = np.random.RandomState(4); S = 512; OUT = 'public/tex/'
def noise(beta=1.6, sx=1, sy=1, lo=0):
    f = np.fft.fftfreq(S) * S; X, Y = np.meshgrid(f * sx, f * sy); r = np.hypot(X, Y); r[0, 0] = 1
    a = r ** -beta; a[r < lo] = 0; a[0, 0] = 0
    n = np.real(np.fft.ifft2(np.fft.fft2(rs.randn(S, S)) * a)); n = (n - n.mean()) / n.std(); return np.clip(n * .22 + .5, 0, 1)
def ramp(t, cols):
    c = np.array(cols, float); x = np.linspace(0, 1, len(c)); return np.stack([np.interp(t, x, c[:, i]) for i in range(3)], -1)
def save(name, a, q=82): Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(OUT + name + '.webp', quality=q)
def strokes(n, ln, cols, ang=None, w=(1, 3), bg=None):
    im = bg or Image.new('RGB', (S * 2, S * 2)); d = ImageDraw.Draw(im); W = S * 2
    for _ in range(n):
        x, y = rs.randint(0, W, 2); a = ang + rs.randn() * .25 if ang is not None else rs.rand() * 6.28; l = ln * rs.uniform(.5, 1.3); c = tuple(int(v * rs.uniform(.75, 1.2)) for v in cols[rs.randint(len(cols))])
        for ox in (-W, 0, W):
            for oy in (-W, 0, W):
                if -ln < x + ox < W + ln and -ln < y + oy < W + ln: d.line([x + ox, y + oy, x + ox + np.cos(a) * l, y + oy + np.sin(a) * l], fill=c, width=rs.randint(*w))
    return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(float)
# ground
g = ramp(noise(1.2, lo=7), [(44, 52, 22), (66, 78, 32), (88, 98, 44)])
g = strokes(26000, 26, [(70, 88, 34), (92, 108, 46), (52, 68, 26), (118, 120, 62), (98, 100, 52)], bg=Image.fromarray(g.astype('uint8')).resize((S * 2, S * 2))); save('grass', g * (0.85 + .3 * noise(1.2, lo=9))[..., None])
n = noise(1.35, lo=6); d = ramp(n, [(84, 62, 42), (122, 94, 66), (150, 120, 88)]); peb = noise(.7, lo=30); d += ((peb > .74) * 26 - (peb < .24) * 24)[..., None]; save('dirt', d)
save('sand', ramp(noise(1.1, lo=6), [(176, 152, 112), (202, 180, 140), (222, 204, 166)]))
r = noise(1.5); c = np.abs(noise(1.7) - .5) < .012; save('rock', ramp(r, [(70, 68, 64), (112, 108, 100), (150, 146, 134)]) - c[..., None] * 34 + ((noise(1.9) > .62) * np.array([[[-14]], [[2]], [[-22]]])).transpose(1, 2, 0))
# building materials
save('bark', ramp(noise(1.3, sx=1, sy=.18 * 5), [(58, 44, 32), (98, 78, 58), (140, 118, 92)]) * (.7 + .6 * noise(1.1, sx=.5, sy=6))[..., None])
x = np.arange(S); rust = np.clip((noise(1.35, sx=2, sy=.8, lo=4) - .6) * 5, 0, 1) * .7; wave = .5 + .5 * np.sin(x / S * 2 * np.pi * 16)
tin = np.ones((S, S, 3)) * 205 * (.72 + .3 * wave)[None, :, None] * (.85 + .3 * noise(1.2, sx=3, sy=.4))[..., None]
save('tin', tin * (1 - rust[..., None]) + ramp(noise(1.0), [(74, 38, 20), (132, 72, 36), (168, 102, 56)]) * rust[..., None])
def brick(w, h, mortar):
    im = np.zeros((S, S, 3)); hh = np.zeros((S, S))
    for j in range(S // h):
        for i in range(-1, S // w + 1):
            x0 = i * w + (w // 2 if j % 2 else 0); col = np.array([(150, 74, 52), (166, 86, 60), (132, 62, 46), (174, 100, 72)][rs.randint(4)]) * rs.uniform(.85, 1.1)
            for ox in (0, S if x0 < 0 else 0):
                a, b = max(0, x0 + 3 + ox), min(S, x0 + w - 3 + ox)
                if b > a: im[j * h + 3:(j + 1) * h - 3, a:b] = col; hh[j * h + 3:(j + 1) * h - 3, a:b] = 1
    m = hh[..., None]; return im * m + np.array(mortar) * (1 - m), hh
b, hh = brick(64, 32, (150, 140, 124)); b = b * (.72 + .56 * noise(1.0))[..., None]; moss = np.clip((noise(1.9) - .6) * 4, 0, .5)[..., None]; save('brick', b * (1 - moss) + np.array((62, 66, 40)) * moss)
pl = ramp(noise(1.8), [(168, 160, 140), (206, 198, 178), (222, 216, 198)]) * (.9 + .2 * noise(.8))[..., None]; peel = np.clip((noise(1.9) - .64) * 30, 0, 1)[..., None]; save('plaster', pl * (1 - peel) + b * .9 * peel)
save('concrete', ramp(noise(1.5), [(112, 110, 104), (146, 143, 135), (168, 165, 156)]) * (.9 + .2 * noise(.5))[..., None])
p = ramp(noise(1.2, sx=.25, sy=5).T.T, [(92, 66, 42), (134, 100, 66), (164, 128, 88)])
for i in range(8): p[i * 64:i * 64 + 64] *= rs.uniform(.78, 1.12); p[i * 64:i * 64 + 3] *= .35
save('planks', p)
save('hay', strokes(24000, 60, [(196, 164, 88), (168, 134, 66), (216, 188, 116), (132, 102, 50)], w=(2, 4)))
# cut-outs
def leaves(name, n, cols, L, Wd, spread, size=512):
    W = size * 2; im = Image.new('RGBA', (W, W), (*cols[0], 0)); 
    for k in range(n):
        a = rs.rand() * 6.28; r = W * spread * np.sqrt(rs.rand()); x, y = W / 2 + np.cos(a) * r, W / 2 + np.sin(a) * r; t = a + rs.randn() * 1.6; l = L * rs.uniform(.7, 1.25); w = Wd * rs.uniform(.8, 1.2); sh = .5 + .65 * k / n; c = cols[rs.randint(len(cols))]
        lay = ImageDraw.Draw(im); u = np.array([np.cos(t), np.sin(t)]); v = np.array([-u[1], u[0]]); q = np.linspace(0, 1, 9); prof = np.sin(q * np.pi) ** .8 * (1 - q * .35)
        P = [tuple(np.array([x, y]) + u * l * s + v * w * f) for s, f in zip(q, prof)]; Q = [tuple(np.array([x, y]) + u * l * s - v * w * f) for s, f in zip(q, prof)][::-1]
        lay.polygon(P + Q, fill=(*[int(min(255, z * sh)) for z in c], 255)); lay.polygon(P + [Q[0], Q[-1]], fill=(*[int(min(255, z * sh * 1.16)) for z in c], 255)); lay.line([(x, y), tuple(np.array([x, y]) + u * l)], fill=(*[int(z * sh * .7) for z in c], 255), width=2)
    bleed(im, name, size)
def blur(a, r):
    fy, fx = np.fft.fftfreq(a.shape[0]), np.fft.fftfreq(a.shape[1]); return np.maximum(0, np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx[None] ** 2 + fy[:, None] ** 2)))))
def bleed(im, name, size):
    im = im.resize((size, im.height * size // im.width), Image.LANCZOS); a = np.asarray(im).astype(float); col = a[..., :3] * a[..., 3:] / 255; al = a[..., 3] / 255
    c2, a2 = col.copy(), al.copy()
    for rad in (2, 5, 12, 30, 80):
        cb = np.stack([blur(col[..., i], rad) for i in range(3)], -1); ab = blur(al, rad); m = (a2 < .02)
        c2[m] = cb[m]; a2[m] = ab[m]
    rgb = c2 / np.maximum(a2, 1e-4)[..., None]; Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al * 255]).astype('uint8')).save(OUT + name + '.webp', quality=84, exact=True)
leaves('leaves', 330, [(62, 88, 30), (78, 104, 36), (50, 74, 26), (96, 114, 44)], 150, 25, .40)
leaves('bamboo', 260, [(104, 122, 48), (122, 136, 58), (84, 104, 40)], 170, 12, .38)
W, Hh = 1024, 256; im = Image.new('RGBA', (W * 2, Hh * 2), (60, 90, 30, 0)); d = ImageDraw.Draw(im)
for i in range(170):
    x = 40 + i / 170 * (W * 2 - 130); l = Hh * .92 * np.sin((i / 170 * .86 + .12) * np.pi) ** .55
    for s in (-1, 1): c = [int(z * rs.uniform(.75, 1.2)) for z in (76, 104, 38)]; e = (x + l * .62 + rs.randn() * 10, Hh + s * l * rs.uniform(.86, 1)); d.polygon([(x - 6, Hh), (x + 7, Hh), e], fill=(*c, 255))
d.line([(0, Hh), (W * 2 - 40, Hh)], fill=(134, 128, 62, 255), width=12); bleed(im, 'palm', W)
W = 512; im = Image.new('RGBA', (W * 2, W * 2), (70, 86, 34, 0)); d = ImageDraw.Draw(im)
for i in range(95):
    x = W * 2 * rs.uniform(.12, .88); h = W * 2 * rs.uniform(.35, .97); lean = rs.randn() * 120 + (x - W) * .22; c = [int(z * rs.uniform(.7, 1.3)) for z in [(84, 104, 40), (104, 118, 50), (138, 132, 70)][rs.randint(3)]]; w = rs.uniform(7, 13)
    q = np.linspace(0, 1, 8); L = [(x + lean * t * t - w * (1 - t), W * 2 - h * t) for t in q]; R = [(x + lean * t * t + w * (1 - t), W * 2 - h * t) for t in q][::-1]; d.polygon(L + R, fill=(*c, 255))
bleed(im, 'tuft', 256)
