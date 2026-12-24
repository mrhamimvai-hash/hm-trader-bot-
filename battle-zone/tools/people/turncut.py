"""python turncut.py <name>: the person off the plain grey wall in f/<name>/NNN.png. seg/<name>/NNN.png (rembg, birefnet-general-lite) says where the person is;
the colour against the wall says how much of each edge pixel and lock of hair is the person. Out: cut/<name>/NNN.png"""
import sys, cv2, numpy as np, glob, os
from multiprocessing import Pool
name = sys.argv[1]; HAIR = {'neel': 420, 'shuvro': 330}[name]
def one(p):
    f = os.path.basename(p); im = cv2.imread(f'f/{name}/{f}').astype(np.float32); g = cv2.imread(p, 0).astype(np.float32) / 255; h, w = g.shape
    n, l, st, _ = cv2.connectedComponentsWithStats((g > .3).astype(np.uint8)); big = 1 + st[1:, 4].argmax(); g = np.where((l == big) | (l == 0), g, 0) * (cv2.dilate((l == big).astype(np.uint8), np.ones((9, 9), np.uint8)))
    far = (cv2.dilate((g > .02).astype(np.uint8), np.ones((41, 41), np.uint8)) == 0).astype(np.float32); b = lambda x, s: cv2.resize(cv2.GaussianBlur(cv2.resize(x, (w // 4, h // 4), interpolation=cv2.INTER_AREA), (0, 0), s), (w, h)); k = b(far, 22); wall = np.dstack([b(im[..., i] * far, 22) for i in range(3)]) / (k[..., None] + 1e-4)
    e = (g > .5).astype(np.uint8); sure = cv2.erode(e, np.ones((9, 9), np.uint8)).astype(np.float32); near = cv2.dilate(e, np.ones((13, 13), np.uint8)); near[:HAIR] = cv2.dilate(e, np.ones((41, 41), np.uint8))[:HAIR]
    k = cv2.GaussianBlur(sure, (0, 0), 8); fg = np.dstack([cv2.GaussianBlur(im[..., i] * sure, (0, 0), 8) for i in range(3)]) / (k[..., None] + 1e-4); D = fg - wall; dd = (D * D).sum(2); m = np.clip((((im - wall) * D).sum(2) / np.maximum(dd, 700) - .12) / .7, 0, 1) * near
    t = np.clip((np.sqrt(dd) - 45) / 40, 0, 1) * (k > .02); hair = np.zeros_like(g); hair[:HAIR] = 1; hair = cv2.GaussianBlur(hair, (0, 0), 12); dark = np.clip((95 - fg.mean(2)) / 30, 0, 1) if name == 'shuvro' else np.clip((fg[..., 0] - fg[..., 2] - 20) / 30, 0, 1)
    a = g * (1 - hair * t * dark) + np.maximum(m, g * .0) * hair * t * dark; a = np.where(sure > 0, np.maximum(a, g), a)
    A = np.clip(a, .12, 1)[..., None]; c = np.clip((im - wall * (1 - A)) / A, 0, 255); c = np.where(a[..., None] > .97, im, c); c = np.where(a[..., None] < .3, fg * (k[..., None] > .02) + im * (k[..., None] <= .02), c)
    a[a < .03] = 0; cv2.imwrite(f'cut/{name}/{f}', np.dstack([c, a * 255]).round().clip(0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 1])
if __name__ == '__main__':
    cv2.setNumThreads(1); os.makedirs('cut/' + name, exist_ok=True); fs = sorted(glob.glob(f'seg/{name}/*.png'))
    if len(sys.argv) > 2: fs = [f'seg/{name}/{int(x):03d}.png' for x in sys.argv[2].split(',')]
    Pool(3).map(one, fs)
