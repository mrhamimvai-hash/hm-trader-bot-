"""python fronts.py DIR walls.webp   - puts the pictures 0.png .. 7.png of the real rooms (S.front(k) of samples/shops) into the open shops of the wall pictures"""
import sys, numpy as np, cv2
D, W = sys.argv[1:3]; a = cv2.imread(W); N = a.shape[1]; y0, y1, x0, x1 = round(.2 * N), round(.93 * N), round(.05 * N), round(.95 * N)
for k in range(8):
    t = a[(16 + k) * N:(17 + k) * N]; r = cv2.resize(cv2.imread(f'{D}/{k}.png'), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32)
    p = (r[y0:y1, x0:x1] / 255) ** 2.2 * .72; t[y0:y1, x0:x1] = (p ** (1 / 2.2) * 255).clip(0, 255)
cv2.imwrite(W, a, [cv2.IMWRITE_WEBP_QUALITY, 86])
