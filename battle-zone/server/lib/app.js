import http from 'node:http'; import crypto from 'node:crypto'; import { WebSocketServer } from 'ws';
import { openDb } from './db.js'; import { people, Refuse } from './people.js'; import { rooms } from './rooms.js';
/** `check(body)` asks the login service who somebody is: { way, sub, name } */
export function makeServer({ url, direct, check, site = {} }) {
  const inst = crypto.randomBytes(6).toString('hex'), db = openDb({ url, direct, id: inst }), folk = people(db), room = rooms(db, folk, inst), hits = new Map();
  const DO = { guest: folk.guest, enter: folk.enter, leave: folk.leave, erase: folk.erase, save: folk.save, beat: folk.beat, ask: folk.ask, drop: folk.drop, call: folk.call, open: room.open, join: room.join, quit: room.quit, site: async () => site, code: async b => { if (!check) throw new Refuse('nologin', 503); return { code: await folk.code(await check(b), b.challenge) }; } };
  const often = (ip, a) => { const now = Date.now(), k = ip + (a === 'guest' ? 'g' : ''), h = hits.get(k); if (hits.size > 5000) hits.clear(); if (!h || now - h.t > 60000) { hits.set(k, { t: now, n: 1 }); return false; } return ++h.n > (a === 'guest' ? 12 : 240); };
  const server = http.createServer(async (req, res) => {
    const say = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    if (req.method === 'OPTIONS') return say(200, {}); if (req.method !== 'POST') return say(200, { ok: true, game: 'Final Rush' });
    try {
      let s = req.body !== undefined && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : null; if (!s) { let text = ''; for await (const c of req) { text += c; if (text.length > 40000) throw new Refuse('big', 413); } try { s = JSON.parse(text); } catch { throw new Refuse('json'); } }
      const f = Object.hasOwn(DO, s?.a) && DO[s.a]; if (!f) throw new Refuse('what', 404); const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0]; if (often(ip, s.a)) throw new Refuse('slow', 429); say(200, await f(s));
    } catch (e) { if (e instanceof Refuse) return say(e.code, { no: e.message }); console.error('api:', e.message); say(500, { no: 'server' }); }
  });
  const wss = new WebSocketServer({ server, maxPayload: 128 * 1024 }); wss.on('connection', ws => room.line(ws)); server.stop = async () => { for (const c of wss.clients) c.terminate(); await new Promise(r => server.close(r)); await new Promise(r => setTimeout(r, 100)); await db.close(); }; server.db = db; server.room = room; return server;
}
