# soles.py: the bright blue soles of Neel's boots become black rubber, on the model and on the lobby photograph
import json, struct, numpy as np, cv2
D = 'public/humans/neel'; b = open(D + '.bin', 'rb').read(); n = struct.unpack_from('<I', b, 4)[0]; m = json.loads(b[8:8 + n]); T = {'u2': '<u2', 'i1': 'i1', 'u1': 'u1'}; A = {k: np.frombuffer(b, T[t], c, 8 + n + o) for k, t, o, c in m['arrays']}
y = m['lo'][1] + A['position'].reshape(-1, 3)[:, 1] / 65535 * (m['hi'][1] - m['lo'][1])
def dark(im, where):
    c = im[..., :3].astype(np.float32); B, G, R = c[..., 0], c[..., 1], c[..., 2]; k = np.clip((B - np.maximum(R, G) * 1.12 - 6) / 14, 0, 1) * where; g = (B * .20 + 12)[..., None] * np.array([1.06, 1, .98]); c = c * (1 - k[..., None]) + g * k[..., None]; im[..., :3] = np.clip(c, 0, 255).round().astype(np.uint8); return int((k > .5).sum())
t = cv2.imread(D + '.webp', -1); h, w = t.shape[:2]; uv = A['uv'].reshape(-1, 2) / 65535 * [w, h]; mask = np.zeros((h, w), np.uint8); I = A['index0'].reshape(-1, 3)
for f in I[(y[I] < .3).all(1)]: cv2.fillConvexPoly(mask, uv[f].round().astype(np.int32), 1)
mask = cv2.dilate(mask, np.ones((5, 5), np.uint8)); print('model', dark(t, mask.astype(np.float32)), 'of', mask.sum()); cv2.imwrite(D + '.webp', t, [cv2.IMWRITE_WEBP_QUALITY, 92])
p = cv2.imread(D + '_front.webp', -1); w2 = np.zeros(p.shape[:2], np.float32); w2[int(p.shape[0] * .845):] = 1; print('photo', dark(p, w2)); cv2.imwrite(D + '_front.webp', p, [cv2.IMWRITE_WEBP_QUALITY, 90])
