import http from 'node:http'; import { WebSocket, WebSocketServer } from 'ws';
/** The door of the server when the database sleeps in a box: everything goes on to the box. `find(again)` gives { url, key }, waking the box if need be; `again` when the last answer did not work */
export function makeGate({ find, used = () => {} }) {
  const head = (req, b) => ({ 'x-fr-key': b.key, 'x-fr-ip': String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0] });
  /** the box can fall asleep between two calls: once more, after looking for it anew */
  const ask = async (req, text, again) => { const b = await find(again); let r; try { r = await fetch(b.url + '/api/server', { method: 'POST', body: text, headers: head(req, b), signal: AbortSignal.timeout(15000) }); if (r.headers.get('x-fr') !== '1') throw new Error('box answers ' + r.status); return { code: r.status, text: await r.text() }; } catch (e) { if (again) throw e; return ask(req, text, true); } };
  const server = http.createServer(async (req, res) => {
    const say = (code, text) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'cache-control': 'no-store' }); res.end(text); };
    if (req.method === 'OPTIONS') return say(200, '{}'); if (req.method !== 'POST') return say(200, '{"ok":true,"game":"Final Rush"}');
    try { let text = ''; if (req.body !== undefined && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) text = JSON.stringify(req.body); else for await (const c of req) { text += c; if (text.length > 40000) return say(413, '{"no":"big"}'); } const r = await ask(req, text, false); say(r.code, r.text); used(); } catch (e) { console.error('gate:', e.message); say(503, '{"no":"server"}'); }
  });
  const wss = new WebSocketServer({ server, maxPayload: 128 * 1024 }); wss.on('connection', async (ws, req) => {
    const wait = []; let to = null, gone = false; const pass = (d, bin) => to.send(bin ? d : d.toString()); ws.on('message', (d, bin) => { if (to) pass(d, bin); else if (wait.length < 50) wait.push([d, bin]); }); ws.on('error', () => {}); ws.on('close', () => { gone = true; to?.close(1000); });
    const open = async again => { const b = await find(again); return new Promise((ok, no) => { const c = new WebSocket(b.url.replace(/^http/, 'ws') + '/api/server', { headers: head(req, b), maxPayload: 4e6, handshakeTimeout: 10000 }); c.on('open', () => ok(c)); c.on('error', no); c.on('message', (d, bin) => { if (ws.readyState === 1) ws.send(bin ? d : d.toString()); }); c.on('close', code => { if (to === c && !gone) ws.close(code >= 4000 ? code : 1012); }); }); };
    try { const c = await open(false).catch(() => open(true)); if (gone) return c.close(1000); to = c; for (const m of wait.splice(0)) pass(...m); used(); } catch (e) { console.error('gate line:', e.message); if (!gone) ws.close(1013, 'asleep'); }
  });
  server.stop = async () => { for (const c of wss.clients) c.terminate(); await new Promise(r => server.close(r)); }; return server;
}
