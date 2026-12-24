# cover.py: the opening picture and the app icon, Shuvro and Neel from their lobby photographs. Run in battle-zone/. Needs stage.webp from grade.py
from PIL import Image, ImageFilter, ImageDraw, ImageChops, ImageEnhance
import numpy as np, random
random.seed(5); P = 'public/'; W, H = 1920, 885
def man(n, h):
    im = Image.open(f'{P}humans/{n}_front.webp').convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda a: 255 * (a > 40)).getbbox()); return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
def tone(im, warm, k=1.):
    a = np.asarray(im).astype(np.float32) / 255; a[..., :3] = np.clip(a[..., :3] * k * np.array([1 + .06 * warm, 1, 1 - .09 * warm]), 0, 1); return Image.fromarray((a * 255).astype('uint8'), 'RGBA')
bg = Image.open(P + 'ui/stage.webp').convert('RGB'); s = H / bg.height * 1.04; bg = bg.resize((round(bg.width * s), round(bg.height * s)), Image.LANCZOS); x0 = (bg.width - W) // 2 + 20; bg = bg.crop((x0, bg.height - H, x0 + W, bg.height)).filter(ImageFilter.GaussianBlur(1.6)).convert('RGBA')
for n, h, cx, feet in (('shuvro', 770, 1215, 846), ('neel', 800, 830, 872)):
    m = tone(man(n, h), 1, .97); A = m.getchannel('A'); x, y = cx - m.width // 2, feet - h
    # his shadow falls on the ground to the left and behind him, darkest under the soles
    sh = Image.new('L', (W, H)); q = A.resize((m.width, round(h * .24))); k = 2.1; q2 = Image.new('L', (W, H)); q2.paste(q, (x, feet - 12 - q.height)); q2 = q2.transform((W, H), Image.AFFINE, (1, -k, k * (feet - 12), 0, 1, 0), Image.BILINEAR); sh = q2.filter(ImageFilter.GaussianBlur(5)).point(lambda a: int(a * .5))
    low = A.crop((0, h - 60, m.width, h)); c = Image.new('L', (W, H)); c.paste(low.resize((m.width, 26)), (x, feet - 18)); sh = ImageChops.lighter(sh, c.filter(ImageFilter.GaussianBlur(7)).point(lambda a: int(a * .85)))
    bg = Image.composite(Image.new('RGBA', (W, H), (14, 14, 8, 255)), bg, sh); bg.alpha_composite(m, (x, y))
a = np.asarray(bg.convert('RGB')).astype(np.float32) / 255; yy, xx = np.mgrid[0:H, 0:W]; a *= (1 - np.clip(np.hypot((xx / W - .5) * 1.1, yy / H - .5) - .45, 0, 1) * .9)[..., None]
lay = Image.new('RGB', (W, H)); d = ImageDraw.Draw(lay)
for _ in range(90):
    x, y = random.random() * W, random.random() ** .7 * H
    if 640 < x < 1390 and y < 420: continue # none over the faces
    r = random.choice([.8, 1.2, 1.8]); k = random.uniform(.4, 1); d.line([x, y, x + random.uniform(2, 9) * r, y - random.uniform(2, 7) * r], fill=(int(255 * k), int(150 * k), int(40 * k)), width=max(1, round(r * 1.4)))
g, f = (np.asarray(lay.filter(ImageFilter.GaussianBlur(b))).astype(np.float32) / 255 for b in (5, .7)); a = 1 - (1 - a) * (1 - np.clip(f + g * 1.4, 0, 1))
Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(P + 'ui/cover.webp', quality=86, method=6)
# the icon: Neel, large, on orange; the name comes from the old icon's own letters
old = Image.open('tools/art/icon-name.png').convert('L'); n = 512; yy, xx = np.mgrid[0:n, 0:n]; t = np.clip(1 - np.hypot(xx - 300, yy - 170) / 420, 0, 1)[..., None]; ic = Image.fromarray((np.array([226, 134, 10]) + t * np.array([24, 40, 30])).clip(0, 255).astype('uint8'), 'RGB').convert('RGBA')
m = man('neel', 1500); m = tone(m, .3, 1.06); ic.alpha_composite(m.crop((m.width // 2 - 256, 0, m.width // 2 + 256, 496)), (0, 16))
fade = Image.fromarray((np.clip((yy - 290) / 110, 0, 1) * 245).astype('uint8')); ic = Image.composite(Image.new('RGBA', (n, n), (18, 10, 2, 255)), ic, fade); ic = Image.composite(Image.new('RGBA', (n, n), (255, 255, 255, 255)), ic, old); ic.convert('RGB').save(P + 'icon.png', optimize=True)
