"""The front photograph as a cut-out with soft hair, for the lobby. python card.py <name> <concept dir> <out.webp>   (wall behind the person: plain grey)"""
import sys, cv2, numpy as np
from PIL import Image
name, src, out = sys.argv[1:]; im = cv2.imread(f'{src}/{name}-front.jpg').astype(np.float32); hard = (cv2.imread(f'{src}/{name}-front-cut.png', -1)[..., 3] > 127).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(hard); hard = (lab == 1 + st[1:, 4].argmax()).astype(np.uint8)
far = cv2.dilate(hard, np.ones((61, 61), np.uint8)) == 0; far[-260:] = 0; h, w = hard.shape
# the wall: a smooth surface through everything well away from the person
w8 = far.astype(np.float32); wall = np.dstack([cv2.GaussianBlur(im[..., i] * w8, (0, 0), 60) for i in range(3)]) / (cv2.GaussianBlur(w8, (0, 0), 60)[..., None] + 1e-4)
wall = np.where(far[..., None], cv2.GaussianBlur(im, (0, 0), 9), wall)
sure = cv2.erode(hard, np.ones((9, 9), np.uint8)); a = cv2.GaussianBlur(cv2.erode(hard, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.1)
# hair: how far is a pixel from the wall, against the hair next to it
Y = np.where(hard)[0].min() + {'shuvro': 215}.get(name, 320); near = cv2.dilate(hard, np.ones((45, 45), np.uint8)); fg = im.copy(); s = cv2.erode(hard, np.ones((15, 15), np.uint8)).astype(np.float32); sig = 14
hair = np.dstack([cv2.GaussianBlur(im[..., i] * s, (0, 0), sig) for i in range(3)]) / (cv2.GaussianBlur(s, (0, 0), sig)[..., None] + 1e-4); d = hair - wall; m = np.clip(((im - wall) * d).sum(2) / np.maximum((d * d).sum(2), 900), 0, 1); m = np.clip((m - .12) / .62, 0, 1)
plain = (np.linalg.norm(im - wall, axis=2) < 75) & (np.ptp(im, axis=2) < 40); sure = np.where(cv2.dilate((plain & (cv2.erode(hard, np.ones((41, 41), np.uint8)) == 0)).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, 0, sure) # wall seen between the locks
top = np.zeros((h, w), np.float32); top[:Y] = 1; skin = (im[..., 2] > im[..., 0] * 1.12) & (hard > 0); m = np.where(sure > 0, 1, m * near); a = np.where((top > 0) & ~skin, m, a)
# the wall taken out of the colour of half-covered pixels
A = np.clip(a, .08, 1)[..., None]; col = np.clip((im - wall * (1 - A)) / A, 0, 255); col = np.where(a[..., None] > .97, im, col); soft = a < .04; k = (a > .5).astype(np.float32); fill = np.dstack([cv2.GaussianBlur(col[..., i] * k, (0, 0), 6) for i in range(3)]) / (cv2.GaussianBlur(k, (0, 0), 6)[..., None] + 1e-4); col = np.where(soft[..., None], fill, col)
a[a < .03] = 0; ys, xs = np.where(hard); y0, y1 = max(0, ys.min() - 40), min(h, ys.max() + 6); x0, x1 = max(0, xs.min() - 12), min(w, xs.max() + 12); o = np.dstack([col, a * 255])[y0:y1, x0:x1].round().clip(0, 255).astype(np.uint8)
Image.fromarray(o[..., [2, 1, 0, 3]]).save(out, quality=90, method=6, exact=True); print(name, o.shape, 'person: left %d right %d top %d feet %d' % (xs.min() - x0, xs.max() - x0, ys.min() - y0, ys.max() - y0))
