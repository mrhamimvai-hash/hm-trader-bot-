/** every sound is synthesised here, except the birds and the engines: those are real recordings (public/audio) */
let ac, out, noise, on = true, hum, song, songUrl;
export function unlock() { if (ac) return ac.resume(); ac = new (window.AudioContext || window.webkitAudioContext)(); const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = on ? 0.8 : 0; out.connect(comp).connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ambience(); sing(); motors(); }
export function setSound(v) { on = v; if (out) out.gain.value = v ? 0.8 : 0; }
function burst(t, dur, vol, freq, q, type, to, dest) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur); f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
function tone(t, dur, vol, a, b, type, dest) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02); }
/** what each gun sounds like: the crack [s, loudness, Hz, falls to], the roll after it [s, loudness, Hz, falls to], the thump [s, loudness, Hz, falls to], and after how many seconds the action is worked by hand */
const SHOT = {
  ak: [[0.15, 0.85, 3300, 420], [0.42, 0.2, 800, 150], [0.11, 0.75, 170, 48]], m4: [[0.11, 0.72, 4600, 700], [0.32, 0.15, 1100, 210], [0.08, 0.5, 215, 65]], m14: [[0.17, 0.95, 4200, 430], [0.75, 0.24, 950, 105], [0.14, 0.8, 190, 43]], m7: [[0.12, 0.5, 1700, 260], [0.5, 0.16, 520, 95], [0.15, 0.7, 150, 42]],
  ump: [[0.1, 0.62, 3000, 520], [0.24, 0.12, 850, 200], [0.09, 0.6, 180, 62]], mp5: [[0.08, 0.58, 4400, 900], [0.2, 0.1, 1200, 260], [0.06, 0.4, 250, 88]], skorp: [[0.055, 0.5, 5600, 1400], [0.14, 0.08, 1600, 380], [0.045, 0.3, 330, 120]], mp40: [[0.09, 0.62, 3700, 680], [0.24, 0.12, 950, 220], [0.07, 0.48, 215, 72]],
  m1887: [[0.3, 1, 2300, 220], [0.75, 0.28, 560, 100], [0.22, 1, 120, 34], 0.3], m10: [[0.22, 0.88, 2900, 300], [0.45, 0.2, 700, 140], [0.16, 0.8, 145, 42]], m590: [[0.27, 0.98, 2600, 250], [0.6, 0.25, 600, 120], [0.2, 0.9, 130, 38], 0.36],
};
/** pos: { d: metres away, pan: -1..1 } */
export function play(name, pos = { d: 0, pan: 0 }) {
  if (!ac || !on || ac.state !== 'running') return; const far = { shot: 170, step: 24, boom: 60 }[name.startsWith('gun') || name === 'boom' ? 'shot' : name === 'step' || name === 'stroke' ? 'step' : 'boom']; const k = Math.max(0, 1 - pos.d / far); if (k <= 0) return; const v = k * k, t = ac.currentTime, lp = ac.createBiquadFilter(), pan = ac.createStereoPanner(); lp.type = 'lowpass'; lp.frequency.value = 900 + 15000 * v; pan.pan.value = pos.pan * Math.min(1, pos.d / 6); lp.connect(pan).connect(out); const D = lp;
  const gun = name.startsWith('gun-') && SHOT[name.slice(4)]; if (gun) { const [a, b, c, work] = gun; for (const q of [a, b]) burst(t, q[0], q[1] * v, q[2], 0.55, 'lowpass', q[3], D); tone(t, c[0], c[1] * v, c[2], c[3], 'triangle', D); if (work) { burst(t + work, 0.05, 0.12 * v, 2500, 2, 'bandpass', 0, D); burst(t + work + 0.13, 0.05, 0.14 * v, 1900, 2, 'bandpass', 0, D); } return; }
  switch (name) {
    case 'drop': for (const o of [0, 0.28]) tone(t + o, 0.22, 0.2, 740, 740, 'square', D); tone(t + 0.56, 0.4, 0.22, 990, 980, 'square', D); break;
    case 'open': burst(t, 0.09, 0.4 * v, 1400, 1.5, 'bandpass', 500, D); burst(t + 0.12, 0.3, 0.35 * v, 500, 0.8, 'bandpass', 200, D); tone(t + 0.12, 0.2, 0.3 * v, 120, 60, 'triangle', D); break;
    case 'boom': burst(t, 0.5, 1.2 * v, 1800, 0.5, 'lowpass', 120, D); burst(t, 1.8, 0.6 * v, 420, 0.4, 'lowpass', 50, D); tone(t, 0.5, 1 * v, 95, 26, 'sine', D); break;
    case 'crash': burst(t, 0.25, 0.7 * v, 1500, 0.7, 'bandpass', 300, D); burst(t + 0.03, 0.18, 0.3 * v, 4200, 2, 'bandpass', 1800, D); tone(t, 0.16, 0.5 * v, 120, 45, 'triangle', D); break;
    case 'door': burst(t, 0.07, 0.4 * v, 900, 1, 'bandpass', 300, D); tone(t, 0.08, 0.3 * v, 140, 70, 'sine', D); break;
    case 'down': tone(t, 0.3, 0.3, 330, 130, 'sawtooth', D); burst(t, 0.3, 0.3, 400, 0.8, 'lowpass', 100, D); break;
    case 'up': [440, 660, 880].forEach((f, i) => tone(t + i * 0.09, 0.2, 0.2, f, f, 'triangle', D)); break;
    case 'fist': burst(t, 0.12, 0.3 * v, 700, 1, 'bandpass', 250, D); break;
    case 'empty': burst(t, 0.03, 0.25, 3200, 4, 'bandpass', 0, D); break;
    case 'reload': for (const [o, f] of [[0.1, 1800], [0.75, 1300], [1.5, 2400], [1.62, 1700]]) burst(t + o, 0.05, 0.28 * v, f, 3, 'bandpass', 0, D); break;
    case 'step': burst(t, 0.09, 0.16 * v, 420, 0.8, 'lowpass', 160, D); burst(t, 0.05, 0.05 * v, 2400, 0.8, 'highpass', 0, D); break;
    case 'splash': burst(t, 0.5, 0.5 * v, 2200, 0.5, 'lowpass', 320, D); burst(t + 0.05, 0.6, 0.18 * v, 3600, 0.7, 'bandpass', 900, D); break;
    case 'stroke': burst(t, 0.28, 0.2 * v, 900, 0.7, 'bandpass', 380, D); burst(t + 0.05, 0.22, 0.06 * v, 3000, 0.8, 'bandpass', 1300, D); break;
    case 'land': burst(t, 0.2, 0.45 * v, 350, 0.7, 'lowpass', 90, D); break;
    case 'hit': tone(t, 0.05, 0.25, 1500, 1100, 'square', D); break;
    case 'head': tone(t, 0.06, 0.3, 2300, 1700, 'square', D); tone(t + 0.06, 0.08, 0.2, 3000, 2400, 'square', D); break;
    case 'kill': tone(t, 0.12, 0.3, 660, 660, 'triangle', D); tone(t + 0.1, 0.25, 0.32, 990, 985, 'triangle', D); break;
    case 'hurt': burst(t, 0.12, 0.35, 500, 1, 'lowpass', 150, D); tone(t, 0.1, 0.25, 160, 80, 'sine', D); break;
    case 'pickup': tone(t, 0.07, 0.16, 620, 930, 'triangle', D); break;
    case 'heal': tone(t, 0.25, 0.2, 520, 1040, 'sine', D); break;
    case 'skill': tone(t, 0.4, 0.25 * v, 260, 880, 'sawtooth', D); burst(t, 0.4, 0.15 * v, 800, 1, 'bandpass', 4000, D); break;
    case 'wall': burst(t, 0.3, 0.5 * v, 500, 0.6, 'lowpass', 120, D); tone(t, 0.15, 0.4 * v, 110, 50, 'sine', D); break;
    case 'chute': burst(t, 0.5, 0.5 * v, 300, 0.6, 'bandpass', 1400, D); break;
    case 'zone': for (const o of [0, 0.45, 0.9]) tone(t + o, 0.35, 0.22, 520, 390, 'sawtooth', D); break;
    case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(t + i * 0.14, 0.5, 0.25, f, f, 'triangle', D)); break;
    case 'lose': [440, 370, 294].forEach((f, i) => tone(t + i * 0.22, 0.5, 0.22, f, f * 0.98, 'triangle', D)); break;
    case 'ui': tone(t, 0.05, 0.12, 900, 1200, 'triangle', D); break;
  }
}
/** wind level 0..1 (loud while falling) and engine level 0..1; rev makes the engine sound higher */
export function air(wind, engine, rev = 1) { if (!hum) return; const t = ac.currentTime; hum.w.gain.setTargetAtTime(0.012 + wind * 0.3, t, 0.2); hum.f.frequency.setTargetAtTime(350 + wind * 900, t, 0.2); hum.e.gain.setTargetAtTime(engine * 0.12, t, 0.15); for (const [o, q] of hum.o) o.frequency.setTargetAtTime(q * rev, t, 0.12); hum.lp.frequency.setTargetAtTime(260 * Math.sqrt(rev), t, 0.12); }
function ambience() {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), w = ac.createGain(), e = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 350; w.gain.value = 0.012; s.connect(f).connect(w).connect(out); s.start(); e.gain.value = 0; const os = []; for (const q of [58, 61.5, 117]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; o.connect(e); o.start(); os.push([o, q]); } const lp = ac.createBiquadFilter(); lp.frequency.value = 260; e.connect(lp).connect(out); hum = { w, f, e, lp, o: os };
}

/** real engines: engineFiles({ name: address }) once, then engine(name, 0..1, speed of the engine) as often as you like; no name: silence */
let motorUrls = {}; const motor = {}; let running = null;
export function engineFiles(o) { motorUrls = o; }
export const engineState = () => ({ ...running, ready: Object.keys(motor) });
export function engine(name, level = 0, rev = 1) { running = { name, level, rev }; if (!ac) return; const t = ac.currentTime; for (const k in motor) { const m = motor[k], on = k === name; m.g.gain.setTargetAtTime(on ? level : 0, t, 0.09); if (on) { m.s.playbackRate.setTargetAtTime(rev, t, 0.12); m.lp.frequency.setTargetAtTime(700 + level * 9000, t, 0.15); } } }
async function motors() {
  for (const [k, url] of Object.entries(motorUrls)) try { const b = await ac.decodeAudioData(await (await fetch(url)).arrayBuffer()), s = ac.createBufferSource(), g = ac.createGain(), lp = ac.createBiquadFilter(); s.buffer = b; s.loop = true; s.loopStart = 0.2; s.loopEnd = 0.2 + (k === 'sport' ? 2.2 : 3.2); g.gain.value = 0; lp.type = 'lowpass'; s.connect(lp).connect(g).connect(out); s.start(0, 0.3); motor[k] = { s, g, lp }; } catch (e) { console.warn('no engine', k, e); }
}

/** the birds: call birdFile once with the address, then birds(0..1) as often as you like */
export function birdFile(url) { songUrl = url; }
let sung = 0;
export const birdState = () => ({ playing: !!song && ac.state === 'running', target: sung });
export function birds(level) { sung = level; if (song) song.gain.setTargetAtTime(level * 0.42, ac.currentTime, 0.12); }
async function sing() {
  if (!songUrl) return; try { const buf = await ac.decodeAudioData(await (await fetch(songUrl)).arrayBuffer()), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g).connect(out); s.start(0, Math.random() * buf.duration); song = g; } catch (e) { console.warn('no birds', e); } // the game goes on without them
}
