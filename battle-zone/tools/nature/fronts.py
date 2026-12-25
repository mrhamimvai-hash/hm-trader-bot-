"""Four fronts of old buildings (red upper, red ground, palace upper, palace ground) put at the end of town/walls.webp as tiles 40-43.
   python -I fronts.py front.jpg walls.webp"""
import sys, cv2, numpy as np
from PIL import Image
im = cv2.imread(sys.argv[1]); w = cv2.cvtColor(np.asarray(Image.open(sys.argv[2]).convert('RGB')), cv2.COLOR_RGB2BGR)[:40 * 256]; n = im.shape[0] // 2; out = [w]
for j in (0, 1):
    for i in (0, 1):
        t = cv2.resize(im[j * n + 3:(j + 1) * n - 3, i * n + 3:(i + 1) * n - 3], (256, 256), interpolation=cv2.INTER_AREA).astype(np.float32); m = (t[:, :3].mean(1) + t[:, -3:].mean(1)) / 2 # left and right edge alike
        for k in range(20): f = (1 - k / 20) * .9; t[:, k] = t[:, k] * (1 - f) + m * f; t[:, -1 - k] = t[:, -1 - k] * (1 - f) + m * f
        out.append(t.astype(np.uint8))
Image.fromarray(cv2.cvtColor(np.vstack(out), cv2.COLOR_BGR2RGB)).save(sys.argv[2], quality=86, method=6)
