import { stepPlayer, NO_INPUT } from '../sim/match.js'; import { botInput } from '../sim/bots.js'; import { Writer, unpack, other } from './wire.js';
/** every third step goes out: 20 times a second */
const EVERY = 3, QUIET = 2.5, PAST = 40;
/** This phone works the match out for everybody. `send(to, message)`: `to` is a number from the list of the room, null for all.
 *  `from`: the guest this phone was until now, when the old host has left. */
export class Host {
  constructor(m, send, { from } = {}) {
    this.m = m; this.send = send; this.n = 0; this.tick = 0; this.events = []; this.lines = new Map(); this.away = new Set(); this.want = new Set(); this.past = []; this.writer = new Writer(m); from?.stop(); m.guest = null; m.drive = (p, dt) => this.drive(p, dt); m.sent = () => this.after(); this.all = !!from; m.net = this; this.wait = from ? 0 : 20; this.here = new Set(); m.hold = from ? null : dt => this.hold(dt);
    for (const p of m.players) { p.off = null; if (p.id && !p.isBot) this.lines.set(p.id, { q: [], got: -1, ack: -1, quiet: 0, dry: 0 }); }
  }
  stop() { this.m.drive = this.m.sent = this.m.hold = null; }
  /** nobody jumps before everybody has the map; after a while the match starts anyway */
  hold(dt) { this.wait -= dt; if (this.wait > 0 && this.here.size < this.lines.size) return true; this.m.hold = null; return false; }
  receive(who, msg) {
    const l = this.lines.get(other(this.m, who)); if (!l || !msg) return; this.here.add(who); if (msg.f) this.want.add(who); if (!Array.isArray(msg.i)) return;
    msg.i.forEach((a, k) => { const s = msg.q + k; if (s <= l.got || !Array.isArray(a)) return; l.got = s; l.q.push([s, unpack(a)]); }); l.rt = msg.r; l.quiet = 0; if (l.q.length > 90) l.q.splice(0, l.q.length - 30);
  }
  /** a friend's person: what he pressed, step by step as he pressed it; a bot takes over when nothing comes for a while */
  drive(p, dt) {
    const m = this.m, l = this.lines.get(p.id); if (!l) return stepPlayer(m, p, botInput(m, p, dt), dt); l.quiet += dt;
    if (l.dry && l.q.length && l.q.length < 4 && (l.dry -= dt) > 0) return; l.dry = l.q.length ? 0 : 0.1; // steps come in small packets: a short store of them keeps him from stuttering
    if (!l.q.length) { if (l.quiet > QUIET) { this.away.add(other(m, p.id)); return stepPlayer(m, p, p.state === 'plane' ? NO_INPUT : botInput(m, p, dt), dt); } if (p.state === 'plane') stepPlayer(m, p, NO_INPUT, dt); return; }
    this.away.delete(other(m, p.id)); for (let n = l.q.length > 24 ? 4 : l.q.length > 8 ? 2 : 1; n > 0 && l.q.length && p.alive; n--) { const [s, inp] = l.q.shift(); l.ack = s; if (inp.fire) this.back(p, l.rt, () => stepPlayer(m, p, inp, dt)); else stepPlayer(m, p, inp, dt); }
  }
  /** he shoots at what he sees, and that is a moment ago: put the others back there for this shot */
  back(p, rt, shoot) {
    const old = [...this.past].reverse().find(s => s.t <= rt) || this.past[0]; if (!old || !(rt > 0)) return shoot(); const was = []; for (const q of this.m.players) { if (q === p || !q.alive || q.state !== 'ground') continue; const a = old.at[q.id]; if (Math.hypot(a[0] - q.x, a[2] - q.z) > 9) continue; was.push([q, q.x, q.y, q.z, a]); [q.x, q.y, q.z] = a; }
    shoot(); for (const [q, x, y, z, a] of was) if (q.x === a[0] && q.z === a[2]) { q.x = x; q.y = y; q.z = z; }
  }
  after() {
    const m = this.m; for (const l of this.lines.values()) if (l.q.length > 40) l.q.length = 0; this.past.push({ t: m.time, at: m.players.map(p => [p.x, p.y, p.z]) }); if (this.past.length > PAST) this.past.shift(); this.events.push(...m.events); if (++this.tick % EVERY) return;
    const out = this.writer.snap(this.events); out.n = ++this.n; out.a = this.acks(); this.events = []; if (this.all) { this.all = false; this.send(null, this.full()); this.want.clear(); return; } this.send(null, out); for (const w of this.want) this.send(w, this.full()); this.want.clear();
  }
  acks() { return Object.fromEntries([...this.lines].map(([id, l]) => [other(this.m, id), l.ack])); }
  full() { return { ...new Writer(this.m).snap(), n: this.n, a: this.acks(), f: 1 }; }
}
