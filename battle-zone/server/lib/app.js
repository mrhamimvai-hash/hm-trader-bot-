import http from 'node:http'; import crypto from 'node:crypto'; import { WebSocketServer } from 'ws';
import { openDb } from './db.js'; import { people, Refuse } from './people.js'; import { rooms } from './rooms.js';
/** `key`: only the gate (lib/gate.js) that knows it may speak to us, and it says whose call it is. `check(body)` asks the login service who somebody is: { way, sub, name } */
export function makeServer({ url, direct, check, site = {}, key = '', v = 0 }) {
  const inst = crypto.randomBytes(6).toString('hex'), db = openDb({ url, direct, id: inst }), folk = people(db), room = rooms(db, folk, inst), hits = new Map();
  const DO = { guest: folk.guest, enter: folk.enter, key: folk.key, back: folk.back, leave: folk.leave, erase: folk.erase, save: folk.save, beat: folk.beat, ask: folk.ask, drop: folk.drop, call: folk.call, open: room.open, join: room.join, quit: room.quit, site: async () => site, code: async b => { if (!check) throw new Refuse('nologin', 503); return { code: await folk.code(await check(b), b.challenge) }; } };
  const often = (ip, a) => { const now = Date.now(), few = a === 'guest' || a === 'back', k = ip + (few ? a : ''), h = hits.get(k); if (hits.size > 5000) hits.clear(); if (!h || now - h.t > 60000) { hits.set(k, { t: now, n: 1 }); return false; } return ++h.n > (few ? 12 : 240); };
  const knows = req => !key || (typeof req.headers['x-fr-key'] === 'string' && req.headers['x-fr-key'].length === key.length && crypto.timingSafeEqual(Buffer.from(req.headers['x-fr-key']), Buffer.from(key)));
  const server = http.createServer(async (req, res) => {
    const say = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'cache-control': 'no-store', 'x-fr': '1' }); res.end(JSON.stringify(o)); }; if (!knows(req)) return say(403, { no: 'key' });
    if (req.method === 'OPTIONS') return say(200, {}); if (req.method !== 'POST') return say(200, { ok: true, game: 'Final Rush', v });
    try {
      let s = req.body !== undefined && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : null; if (!s) { let text = ''; for await (const c of req) { text += c; if (text.length > 40000) throw new Refuse('big', 413); } try { s = JSON.parse(text); } catch { throw new Refuse('json'); } }
      const f = Object.hasOwn(DO, s?.a) && DO[s.a]; if (!f) throw new Refuse('what', 404); const ip = String((key && req.headers['x-fr-ip']) || req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0]; if (often(ip, s.a)) throw new Refuse('slow', 429); say(200, await f(s));
    } catch (e) { if (e instanceof Refuse) return say(e.code, { no: e.message }); console.error('api:', e.message); say(500, { no: 'server' }); }
  });
  const wss = new WebSocketServer({ server, maxPayload: 128 * 1024, verifyClient: ({ req }) => knows(req) }); wss.on('connection', ws => room.line(ws)); server.stop = async () => { for (const c of wss.clients) c.terminate(); await new Promise(r => server.close(r)); await new Promise(r => setTimeout(r, 100)); await db.close(); }; server.db = db; server.room = room; return server;
}
