import { Host } from './host.js'; import { Guest } from './guest.js'; import { other } from './wire.js';
/** One match of a room on this phone: whether it works the match out or follows another phone, and the change from one to the other. */
export class Party {
  /** `net`: the Online whose room is playing */
  constructor(net, m) { this.net = net; this.m = m; this.n = net.room.cast.n; this.seat = null; this.host = null; this.asked = 0; this.t = 0; this.rest = 0; this.take(net.room); }
  take(room) {
    if (!room || room.state !== 'play' || room.cast?.n !== this.n) return this.alone(); if (this.solo) return; this.room = room; const m = this.m;
    if (room.host === this.net.id) { if (!(this.seat instanceof Host)) this.seat = new Host(m, (to, msg) => (to === null ? this.net.toAll(msg) : this.net.toOne(to, msg)), { from: this.seat || undefined }); }
    else if (!(this.seat instanceof Guest)) { this.seat?.stop(); this.seat = new Guest(m, msg => this.net.toHost(msg)); this.t = 0; } else if (this.host !== room.host) this.seat.again();
    this.host = room.host;
  }
  /** the room is gone, or done: this phone goes on by itself, with bots for the others */
  alone() { if (this.solo) return; this.solo = true; if (this.seat instanceof Guest) this.seat = new Host(this.m, () => {}, { from: this.seat }); else if (this.seat) this.seat.send = () => {}; }
  frame({ seat, msg }) { if (this.solo) return; if (this.seat instanceof Host) { if (seat !== undefined) this.seat.receive(seat, msg); } else if (seat === undefined) this.seat.receive(msg); }
  /** true while the others are not here yet */
  get waiting() { return this.seat instanceof Host ? !!this.m.hold : !this.seat.ready; }
  /** the friend at the other end of the line does not answer */
  get stuck() { return !this.solo && this.seat instanceof Guest && this.seat.silent > 1.2; }
  step(dt) {
    if (this.solo) return; this.t += dt; const s = this.seat, r = this.room, on = r.people.find(p => p.id === r.host)?.on;
    if (s instanceof Guest) { const wait = s.ready ? s.silent : this.t, most = s.ready ? (on ? 5 : 2) : on ? 45 : 6; if (wait > most && (this.asked -= dt) <= 0) { this.asked = 2; this.net.say({ t: 'claim', epoch: r.epoch }); } return; }
    const over = this.m.phase === 'over' || !r.cast.people.some((p, i) => !p.left && this.m.players[other(this.m, i)].alive); this.rest = over ? this.rest + dt : 0; if (this.rest > 4) { this.rest = -1e9; this.net.say({ t: 'over' }); }
  }
  /** back from another app: what came meanwhile is old */
  wake() { if (this.seat instanceof Guest) { this.seat.again(); this.seat.events = []; this.seat.heard = this.seat.clock; } }
  end() { if (!this.solo) { this.net.say({ t: 'left' }); this.seat.stop(); } this.solo = true; this.m.net = null; }
}
