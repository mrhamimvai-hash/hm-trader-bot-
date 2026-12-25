"""python atlas.py RAWDIR planks.webp concrete.webp OUT.webp OUT.json   - cuts the goods out of the seven sheets (1.png .. 7.png, four rows each)
and packs them; for every thing: where it is, how wide it is for its height, and the edge of it from top to bottom, from which the game turns a solid"""
import sys, json, numpy as np, cv2
RAW, PLANKS, CONC, OUT, OUTJ = sys.argv[1:6]; W, H = 2048, 1024
ROWS = [['jar', 'bottle', 'pack', 'sack'], ['med', 'syrup', 'flat', 'lotion'], ['fold', 'roll', 'scarf', 'dress'], ['paint', 'bucket', 'tool', 'stuff'], ['banana', 'heap', 'big', 'basket'], ['carton', 'blister', 'phone', 'gadget'], ['tea', 'sweet', 'snack', 'bread']]
TALL = {k: round(v * .88) for k, v in dict(jar=92, bottle=104, pack=84, sack=150, med=60, syrup=78, flat=40, lotion=78, fold=130, roll=120, scarf=190, dress=150, paint=74, bucket=110, tool=96, stuff=150, banana=130, heap=110, big=104, basket=120, carton=74, blister=74, phone=60, gadget=92, tea=100, sweet=80, snack=96, bread=104).items()}
items = []
for s, names in enumerate(ROWS):
    im = cv2.imread(f'{RAW}/{s + 1}.png', -1); a = (im[..., 3] > 110).astype('uint8'); n, lab, st, ce = cv2.connectedComponentsWithStats(cv2.dilate(a, np.ones((3, 3), 'uint8')))
    got = [i for i in range(1, n) if st[i, 4] > 2500]; ys = np.array(sorted(ce[i][1] for i in got)); gaps = np.sort(np.argsort(np.diff(ys))[-3:]); lim = [(ys[g] + ys[g + 1]) / 2 for g in gaps]
    for r in range(4):
        row = sorted([i for i in got if sum(ce[i][1] > l for l in lim) == r], key=lambda i: ce[i][0])
        cut = [(i, *st[i][:4]) for i in row]; cut = [q for i, x, y, w, h in cut for q in ([(i, x + w * j // 5, y, w // 5, h) for j in range(5)] if names[r] == 'dress' and w > 2.5 * h else [(i, x, y, w, h)])]  # five shirts and dresses whose sleeves touch
        for k, (i, x, y, w, h) in enumerate(cut):
            c = im[y:y + h, x:x + w].copy(); c[..., 3] = np.where(lab[y:y + h, x:x + w] == i, c[..., 3], 0); t = TALL[names[r]]
            if names[r] in ('tool', 'gadget', 'stuff', 'tea', 'med', 'syrup', 'paint', 'bread', 'lotion', 'jar', 'bottle'): t = max(24, round(t * h / max(st[j, 3] for j in row)))
            f = t / h; c = c.astype(np.float32); al = c[..., 3:] / 255; p = cv2.resize(c[..., :3] * al, (max(4, round(w * f)), t), interpolation=cv2.INTER_AREA); q = cv2.resize(c[..., 3], (max(4, round(w * f)), t), interpolation=cv2.INTER_AREA)[..., None] / 255
            items.append((f'{names[r]}{k}', np.dstack([p / np.maximum(q, .01), q * 255])))
atlas = np.zeros((H, W, 4), np.float32); meta = {}; x = y = band = 0; G = 6
for name, src in (('wood', PLANKS), ('wall', CONC)):
    t = cv2.resize(cv2.imread(src)[..., :3], (180, 180), interpolation=cv2.INTER_AREA).astype(np.float32)
    if name == 'wall': g = t.mean(2, keepdims=True); t = np.repeat(np.clip(g / g.mean(), .6, 1.3) ** .7 * 215, 3, 2)
    items.append((name, np.dstack([np.clip(t, 0, 255), np.full((180, 180), 255.)])))
items.append(('white', np.full((24, 24, 4), 255.)))
for name, c in sorted(items, key=lambda q: -q[1].shape[0]):
    h, w = c.shape[:2]
    if x + w + G > W: x = 0; y += band + G; band = 0
    assert y + h <= H, (name, y, h)
    atlas[y:y + h, x:x + w] = c; band = max(band, h); a = c[..., 3] > 100; prof = []
    for k in range(9):
        m = k / 8 * (h - 1); e = max(1, h / 16); q = np.flatnonzero(a[int(max(0, m - e)):int(min(h, m + e + 1))].any(0)); q = q if len(q) else np.array([w / 2]); prof += [round(float(q[0] / w), 3), round(float((q[-1] + 1) / w), 3)]
    meta[name] = dict(r=[x, y, w, h], p=prof); x += w + G
# the colour runs on past the edges, so that nothing dark shows in the distance
rgb = atlas[..., :3].copy(); m = (atlas[..., 3] > 90).astype(np.float32)
for k in (3, 7, 15, 31): b = cv2.blur(rgb * m[..., None], (k, k)); n = cv2.blur(m, (k, k)); fill = (m == 0) & (n > .001); rgb[fill] = b[fill] / n[fill][:, None]; m[fill] = 1
ok = cv2.imwrite(OUT, np.dstack([rgb, atlas[..., 3]]).clip(0, 255).astype('uint8'), [cv2.IMWRITE_WEBP_QUALITY, 88]); json.dump(dict(size=[W, H], items=meta), open(OUTJ, 'w'), separators=(',', ':')); print(len(meta), 'things, rows used', y + band)
from collections import Counter; print(Counter(''.join(q for q in n if not q.isdigit()) for n in meta))
