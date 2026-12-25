"""Photographed surfaces (Poly Haven, CC0) for walls, ground, wood and tin, in the average colours the game was tuned with.
python surfaces.py <folder with <name>_d.jpg and <name>_n.jpg, 1k> <folder with the painted textures of 0.8.4> public/tex"""
import sys, cv2, numpy as np
P, OLD, OUT = sys.argv[1:4]
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
def tileblur(a, s): p = int(s * 3); return cv2.GaussianBlur(np.pad(a, ((p, p), (p, p), (0, 0)), 'wrap'), (0, 0), s)[p:-p, p:-p]
photo = lambda n, s=1024: lin(cv2.resize(cv2.imread(f'{P}/{n}_d.jpg'), (s, s), interpolation=cv2.INTER_AREA).astype(np.float32) / 255)
bump = lambda n, s=512: cv2.resize(cv2.imread(f'{P}/{n}_n.jpg'), (s, s), interpolation=cv2.INTER_AREA).astype(np.float32)
old = lambda n: lin(cv2.imread(f'{OLD}/{n}.webp').astype(np.float32) / 255)
def fit(a, name, even=.6, keep=0.): # the average of the old one; patches so large that one sees them repeat are made fainter; keep: how much of the photograph's own hue stays
    m = a.mean((0, 1)); a = a * (m / np.maximum(tileblur(a, 90), 1e-4)) ** even; w = old(name).mean((0, 1)); g = w / a.mean((0, 1)); return a * (g * (1 - keep) + keep * w.mean() / a.mean())
def save(name, a, q=86): cv2.imwrite(f'{OUT}/{name}.webp', (srgb(a) * 255).round().clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
def saven(name, a, q=88): cv2.imwrite(f'{OUT}/{name}.webp', a.round().clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
save('concrete', fit(photo('white_plaster_02'), 'concrete', .5)); saven('n_wall', bump('white_plaster_02'))
save('brick', fit(photo('red_bricks_04'), 'brick', .7, .25)); saven('n_brick', bump('red_bricks_04'))
save('planks', fit(photo('weathered_brown_planks'), 'planks', .4) * 1.35); saven('n_planks', bump('weathered_brown_planks'))
t = photo('worn_corrugated_iron'); g = t.mean(2, keepdims=True); t = g + (t - g) * .45; save('tin', fit(t, 'tin', .7, .6)); saven('n_tin', bump('worn_corrugated_iron'))
save('bark', fit(photo('bark_willow_02'), 'bark', .7, .2)); saven('n_bark', bump('bark_willow_02'))
save('dirt', fit(photo('brown_mud_dry'), 'dirt', .8)); saven('n_ground', bump('brown_mud_dry'))
save('grass', fit(photo('leafy_grass'), 'grass', .9)); save('sand', fit(photo('coast_sand_01'), 'sand', .8)); save('rock', fit(photo('mossy_rock'), 'rock', .7, .3)); saven('n_rock', bump('mossy_rock'))
# plaster that has come off: the brick shows where it did in the painted one
o = cv2.imread(f'{OLD}/plaster.webp').astype(np.float32); m = (o[..., 2] - o[..., 0] > 42).astype(np.float32); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((13, 13))); m = tileblur(cv2.resize(m, (1024, 1024))[..., None], 5).reshape(1024, 1024); w = photo('white_plaster_02'); b = photo('red_brick_plaster_patch_02'); m = np.clip((m - .5 + (w.mean(2) / w.mean() - 1) * 1.6) * 9 + .5, 0, 1)
pl = w * (old('plaster')[m[::2, ::2] < .1].mean(0) / w.mean((0, 1))); br = b * (old('brick').mean((0, 1)) / b.mean((0, 1))) ** .7; sh = 1 - .5 * np.clip(tileblur(1 - m[..., None], 7).reshape(1024, 1024), 0, 1) * m; save('plaster', (pl * (1 - m[..., None]) + br * m[..., None]) * sh[..., None])
s = cv2.resize(m, (512, 512)); hgt = tileblur((1 - s)[..., None], 1.2).reshape(512, 512); gx, gy = cv2.Sobel(hgt, cv2.CV_32F, 1, 0), cv2.Sobel(hgt, cv2.CV_32F, 0, 1); n = bump('white_plaster_02') * (1 - s[..., None]) + bump('red_brick_plaster_patch_02') * s[..., None]; n[..., 2] -= gx * 26; n[..., 1] += gy * 26; saven('n_plaster', n)
