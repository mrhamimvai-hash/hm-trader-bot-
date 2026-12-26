/** The line to our server: account, friends, the room, and what goes back and forth in a match. Knows nothing of the screen. */
const HEX = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), WAYS = ['google', 'facebook'];
const secret = () => HEX(crypto.getRandomValues(new Uint8Array(32))), sha = async s => HEX(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export class No extends Error { constructor(why) { super(why); this.why = why; } }
/** a function's connection ends after five minutes: change over to a new one before that */
const RENEW = 240e3, PING = 4000, DEAD = 11000;

/** `save`: { acc, ... } as kept on this phone; `card()`: what others see of me; `profile()`: what is stored for me;
 *  `on(what, data)` hears: people, room, call, line, account, frame */
export class Online {
  constructor({ url, version, save, keep, card, profile, on, renew = RENEW }) { Object.assign(this, { url, version, save, keep, card, profile, on, renew }); this.up = null; this.fault = ''; this.ways = []; this.friends = []; this.asks = []; this.sent = []; this.room = null; this.ws = null; this.tries = 0; this.lag = 0; }
  get id() { return this.save.acc?.id; }
  get boss() { return !!this.room && this.room.host === this.id; }
  async post(a, b = {}) {
    let r; const ask = async () => { const stop = new AbortController(), slow = setTimeout(() => stop.abort(), 25000); /* the server may have to wake up first; AbortSignal.timeout is missing in the browser inside older phones */ try { const q = await fetch(`${this.url}/api/server`, { method: 'POST', body: JSON.stringify({ a, ...b }), signal: stop.signal }), text = await q.text(); try { return { code: q.status, ...JSON.parse(text) }; } catch { throw new Error(`HTTP ${q.status}`); } } catch (e) { throw stop.signal.aborted ? new Error('25s') : e; } finally { clearTimeout(slow); } };
    try { try { r = await ask(); } catch (e) { if (!(e instanceof TypeError)) throw e; await new Promise(f => setTimeout(f, 700)); r = await ask(); } } catch (e) { this.fault = String(e?.message || e).slice(0, 80); this.set(false); throw new No('net'); }
    this.fault = ''; this.set(true); if (r.no) throw new No(r.no); return r;
  }
  set(up) { if (this.up !== up) { this.up = up; this.on('people'); } }
  /** ask as the person of this phone; a guest who is not known to the server yet is made known first */
  async api(a, b) {
    await this.ensure(); try { return await this.post(a, { ...b, token: this.save.acc.token }); }
    catch (e) { if (e.why !== 'login') throw e; const acc = this.save.acc; acc.token = null; this.keep(); if (acc.ways?.length) { this.on('account'); throw e; } await this.ensure(); return this.post(a, { ...b, token: acc.token }); }
  }
  ensure() { const acc = this.save.acc; if (!acc) return Promise.reject(new No('login')); if (acc.token) return Promise.resolve(); if (acc.ways?.length) return Promise.reject(new No('login')); return (this.making ||= this.post('guest', { id: acc.id, name: acc.name, ...this.card() }).then(r => { acc.id = r.id; acc.token = r.token; acc.ways = []; this.keep(); this.on('account'); }).finally(() => { this.making = null; })); }

  // ---- account
  async site() { const r = await this.post('site'); this.ways = (r.login || []).filter(w => WAYS.includes(w)); return this.ways; }
  /** the address of the login page. Only the phone that holds the secret can use the code which comes back */
  async loginPage(way, back) { const s = secret(); this.save.key = { s, t: Date.now() }; this.keep(); return `${this.url}/login.html?way=${way}&c=${await sha(s)}&back=${encodeURIComponent(back)}`; }
  /** gives { prof, known } ; the account of this phone is then the one of this login */
  async login(code) {
    const key = this.save.key; if (!key || !/^[\w-]{20,90}$/.test(code)) throw new No('code'); const acc = this.save.acc, r = await this.post('enter', { code, secret: key.s, token: acc?.token || undefined, name: acc?.name, ...this.card() }); delete this.save.key; return this.become(r);
  }
  become(r, code) {
    const acc = this.save.acc; if (this.room) this.away(); this.save.acc = { kind: r.ways[0] || 'guest', name: r.name, id: r.id, since: acc?.id === r.id ? acc.since : new Date().toLocaleDateString('en-CA'), token: r.token, ways: r.ways, code: code || (acc?.id === r.id ? acc.code : undefined) }; this.keep(); this.on('account', r); return r;
  }
  /** the secret code of this account; what I have now is stored first, so that it comes back with the code */
  async key() { const acc = this.save.acc; if (acc?.code) return acc.code; await this.api('save', { name: acc?.name, prof: this.profile(), ...this.card() }); const { key } = await this.api('key'); acc.code = key; this.keep(); return key; }
  async bring(key) { const r = await this.post('back', { key }); return this.become(r, String(key).toUpperCase().replace(/[^A-Z0-9]/g, '').match(/.{4}/g).join('-')); }
  async out() { const { token } = this.save.acc || {}; this.away(); this.friends = this.asks = this.sent = []; this.save.acc = null; this.keep(); if (token) await this.post('leave', { token }).catch(() => {}); }
  async erase() { await this.api('erase'); this.away(); this.friends = this.asks = this.sent = []; this.save.acc = null; this.keep(); }
  store() { clearTimeout(this.storing); this.storing = setTimeout(() => this.api('save', { name: this.save.acc.name, prof: this.profile(), ...this.card() }).catch(() => {}), 3000); }

  // ---- friends
  /** say that I am here, now and again; `idle()` is true while the page is out of sight */
  start(idle, busy) { const go = async () => { clearTimeout(this.timer); if (!idle() && this.save.acc) await this.beat().catch(() => {}); const some = this.friends.length + this.asks.length + this.sent.length; this.timer = setTimeout(go, this.up === false ? 6e3 : busy() || !some ? 30e3 : 9e3); }; this.go = go; go(); }
  async beat() { const r = await this.api('beat'); Object.assign(this, { friends: r.friends, asks: r.asks, sent: r.sent }); this.on('people'); for (const c of r.calls) this.on('call', c); if (r.room && !this.room && !this.ws && !this.busy) this.connect(); return r; }
  async ask(id) { const r = await this.api('ask', { id }); this.beat().catch(() => {}); return r; }
  async drop(id) { await this.api('drop', { id }); await this.beat().catch(() => {}); }
  async call(id) { if (!this.room) await this.open(); return this.api('call', { id }); }

  // ---- the room
  async busily(f) { this.busy = true; try { return await f(); } finally { this.busy = false; } }
  open(opts) { return this.busily(async () => { this.hang(); await this.api('open', { opts: { ...opts, v: this.version } }); await this.connect(); }); }
  join(code) { return this.busily(async () => { const r = await this.api('join', { code, v: this.version }); if (this.room?.code !== r.code) { this.hang(); await this.connect(); } }); }
  async quit() { this.away(); await this.api('quit').catch(() => {}); }
  away() { this.hang(); if (this.room) { this.room = null; this.on('room', null); } }
  hang() { clearTimeout(this.again); clearTimeout(this.swap); clearInterval(this.pulse); const ws = this.ws, next = this.next; this.ws = this.next = null; this.room = this.room && { ...this.room, stale: true }; for (const s of [ws, next]) try { s?.close(1000); } catch { /* it was not open yet */ } }
  say(o) { if (this.ws?.readyState !== 1) return false; this.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; }
  toHost(msg) { return this.say('h' + JSON.stringify(msg)); }
  toAll(msg) { return this.say('a' + JSON.stringify(msg)); }
  toOne(seat, msg) { return this.say(`o${seat}|${JSON.stringify(msg)}`); }
  /** resolves when the room has answered (or the line failed for good) */
  connect() {
    clearTimeout(this.again); const ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}/api/server`); this.next = ws; let done, first = true; const p = new Promise(r => { done = r; }), slow = setTimeout(() => ws.close(), 25000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'in', token: this.save.acc.token }));
    ws.onmessage = e => {
      if (this.ws !== ws && this.next !== ws && !ws.old) return; this.heard = Date.now(); const s = e.data; if (s === 'p') { this.lag = Date.now() - this.pinged; return; }
      if (s[0] === 'a') return this.on('frame', { msg: JSON.parse(s.slice(1)) }); if (s[0] === 'h') { const k = s.indexOf('|'); return this.on('frame', { seat: +s.slice(1, k), msg: JSON.parse(s.slice(k + 1)) }); }
      const o = JSON.parse(s); if (o.t !== 'room') return;
      if (first) { first = false; clearTimeout(slow); const old = this.ws; this.ws = ws; this.next = null; this.tries = 0; if (old) { old.old = true; setTimeout(() => old.close(), 1500); } this.beatLine(); clearTimeout(this.swap); this.swap = setTimeout(() => this.connect(), this.renew); this.on('line', true); done(true); }
      const before = this.room; this.room = o; o.back = o.state === 'play' && !(before && !before.stale && before.code === o.code && (before.state === 'wait' || (before.cast?.n === o.cast?.n && !before.back))); this.on('room', o);
    };
    ws.onclose = e => {
      clearTimeout(slow); done(false); if (this.ws !== ws && this.next !== ws) return; const main = this.ws === ws; if (main) { this.ws = null; clearInterval(this.pulse); clearTimeout(this.swap); this.on('line', false); } else this.next = null;
      if (main && this.next && e.code === 4002) return; /* the new line has just taken over */ if (e.code === 4001 || e.code === 4000 || (e.code === 4002 && main)) { if (main || !this.ws) this.away(); return; } if (!main && this.ws) { this.swap = setTimeout(() => this.connect(), 5000); return; } this.again = setTimeout(() => this.connect(), Math.min(8000, 400 * 2 ** this.tries++));
    }; return p;
  }
  beatLine() { clearInterval(this.pulse); this.heard = Date.now(); this.pulse = setInterval(() => { if (Date.now() - this.heard > DEAD) { const ws = this.ws; if (!ws) return; ws.close(); ws.onclose({ code: 1006 }); return; } this.pinged = Date.now(); this.say('p'); }, PING); }
}
