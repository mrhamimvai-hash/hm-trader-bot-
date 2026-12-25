"""The sounds of the guns, mixed from free (CC0) recordings of freesound.org.
python guns.py FOLDER_WITH_RECORDINGS OUT   (files are named <number>.mp3)
402791 AK47 at a range, 855842 AK-47, 187677 M16, 438579 rifle outdoors, 182815 silenced rifle, 201671 MP5, 579531 PPSh, 544676 and 707794 shotguns (SPAS 12),
159710 Mossberg 500 shot and pump, 370344 pump, 263513 AR15 handling, 363168 and 677160 reloads, 616757 MP5 reload, 660975 shell going in, 855599 charging handle"""
import subprocess, sys, os, numpy as np
SRC, OUT = sys.argv[1:3]; R = 44100; os.makedirs(OUT, exist_ok=True)
def rd(f, t, d, pitch=1.0):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{f}.mp3', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True).stdout; x = np.frombuffer(r, '<f4').astype(float)[int(t * R):int((t + d) * R)]
    return x if pitch == 1 else np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x)
def eq(x, lo=0, hi=22050, shelf=()):   # cut below lo and above hi; shelf: (hz, gain) bumps an octave wide
    X = np.fft.rfft(x, len(x) + 4096); f = np.fft.rfftfreq(len(x) + 4096, 1 / R) + 1e-3; g = 1 / np.sqrt(1 + (lo / f) ** 6) / np.sqrt(1 + (f / hi) ** 4)
    for h, a in shelf: g = g * (1 + (a - 1) * np.exp(-np.log2(f / h) ** 2))
    return np.fft.irfft(X * g)[:len(x)]
def start(x, k=.25):   # begins exactly at the bang
    i = np.argmax(abs(x) > k * abs(x).max()); return x[max(0, i - 40):]
def env(x, hold, fall):   # stays for hold s, then falls to 1/e in fall s
    t = np.arange(len(x)) / R; return x * np.exp(-np.maximum(0, t - hold) / fall)
def norm(x): return x / (abs(x).max() + 1e-9)
def mix(*parts):   # (sound, loudness, delay)
    n = max(len(x) + int(d * R) for x, _, d in parts); o = np.zeros(n)
    for x, a, d in parts: i = int(d * R); o[i:i + len(x)] += norm(x) * a
    return o
def save(name, x, sec, loud):   # the same loudness of the bang for all, softly limited, faded out
    x = x[:int(sec * R)].copy(); w = int(.06 * R); rms = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'valid').max() if len(x) > w else (x * x).mean()); x = np.tanh(x * loud / rms * 1.1) * .95; n = int(.12 * R); n = min(n, len(x) // 3); x[-n:] *= np.linspace(1, 0, n) ** 2
    p = f'{OUT}/g_{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', p], input=x.astype('<f4').tobytes(), check=True); print(name, round(len(x) / R, 2), os.path.getsize(p))
ak1, ak2 = start(rd('402791', 12.15, 1.4)), start(rd('855842', 0, 1.4)); m16a, m16b, m16c = start(rd('187677', 5.0, 1.3)), start(rd('187677', 3.15, 1.3)), start(rd('187677', 1.7, 1.2))
roll = rd('438579', 7.56, 2.2); mp5 = start(rd('201671', 1.69, .72)); ppsh = start(rd('579531', 0, .56), .5); moss = start(eq(rd('159710', 0, 1.2), 70)); other = start(rd('402791', 31.7, 1.2))
save('ak', mix((env(eq(ak1, 45), .1, .16), 1, 0), (env(eq(ak2, 60, 9000), .08, .12), .7, 0), (eq(roll, 90, 5000), .16, .05)), .95, .34)
save('m4', mix((env(eq(m16a, 50, shelf=((180, 1.6),)), .2, .3), 1, 0), (env(eq(m16b, 200), .03, .2), .35, 0), (eq(roll, 150, 6000), .13, .05)), .85, .3)
save('m14', mix((env(np.interp(np.arange(0, len(m16b) - 1, .8), np.arange(len(m16b)), eq(m16b, 40, shelf=((120, 2.2),))), .25, .35), 1, 0), (env(eq(ak1, 60, 8000), .05, .1), .5, 0), (eq(roll, 60, 5000), .3, .04)), 1.5, .34)
save('m7', mix((eq(start(rd('182815', .9, 1.4)), 60, 5200, ((130, 2.4),)), 1, 0), (eq(roll, 80, 1600), .1, .03), (eq(rd('855599', .5, .3), 500), .12, .11)), .9, .24)
save('mp5', mix((env(eq(mp5, 80, shelf=((2500, 1.4),)), .06, .12), 1, 0), (env(eq(ppsh, 700), .1, .1), .25, 0)), .6, .27)
save('ump', mix((env(eq(np.interp(np.arange(0, len(m16c) - 1, .86), np.arange(len(m16c)), m16c), 60, 5200, ((150, 2),)), .07, .13), 1, 0), (env(eq(mp5, 80, 3500), .05, .1), .5, 0)), .6, .3)
save('skorp', mix((env(eq(np.interp(np.arange(0, len(mp5) - 1, 1.42), np.arange(len(mp5)), mp5), 170, shelf=((3400, 1.8),)), .035, .07), 1, 0), (env(eq(ppsh, 1200), .08, .06), .4, 0)), .4, .23)
save('mp40', mix((env(eq(np.interp(np.arange(0, len(other) - 1, 1.18), np.arange(len(other)), other), 90, 9000), .05, .1), 1, 0), (ppsh, .55, 0)), .6, .28)
pump = [eq(rd('159710', 1.2, .3), 250), eq(rd('159710', 1.64, .3), 250)]
save('m590', mix((env(moss, .3, .3), 1, 0), (env(eq(rd('544676', 0, 1.6), 50, 6000), .1, .3), .5, 0), (eq(roll, 70, 4000), .15, .05), (pump[0], .14, .32), (pump[1], .16, .5)), 1.3, .36)
save('m1887', mix((env(eq(rd('544676', 0, 2), 40, 7000, ((110, 1.8),)), .15, .4), 1, 0), (env(moss, .1, .2), .5, 0), (eq(roll, 60, 4000), .22, .05), (eq(rd('370344', 2.45, .5), 300), .13, .3)), 1.6, .38)
save('m10', mix((eq(start(rd('707794', 1.5, .9)), 50, shelf=((140, 1.8),)), 1, 0), (env(eq(moss, 70), .06, .15), .6, 0), (eq(roll, 100, 5000), .2, .04)), .95, .33)
# handling: magazine out, in, the bolt; shells and pump
def click(name, x, sec, loud=.16): save(name, eq(x, 160), sec, loud)
click('rifle_out', rd('263513', .15, .5), .45); click('rifle_in', mix((rd('263513', 1.02, .2), .6, 0), (rd('263513', 1.52, .4), 1, .1)), .5, .2); click('rifle_bolt', mix((rd('855599', .45, .4), 1, 0), (rd('263513', 4.22, .4), .8, .12)), .5, .18)
click('smg_out', rd('363168', .02, .4), .35); click('smg_in', mix((rd('616757', .66, .3), 1, 0), (rd('363168', .86, .3), .8, .06)), .4, .18); click('smg_bolt', rd('616757', 1.1, .35), .35, .17)
click('shell_in', rd('660975', .58, .45), .4); click('pump', mix((pump[0], 1, 0), (pump[1], 1, .2)), .55, .2); click('lever', rd('370344', 2.42, .6), .55, .18)
