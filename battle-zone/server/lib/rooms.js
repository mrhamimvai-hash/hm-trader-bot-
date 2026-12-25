import crypto from 'node:crypto'; import { Refuse } from './people.js';
/** no letters that look alike */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', SIZE = 4, MODES = ['squad', 'br'], MAPS = ['city', 'village'], newCode = () => Array.from({ length: 5 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const opts = o => ({ mode: MODES.includes(o?.mode) ? o.mode : 'squad', map: MAPS.includes(o?.map) ? o.map : 'city', v: String(o?.v || '').slice(0, 12) });

/** Rooms of up to four friends. What a room is stands in the database; the lines of its people may hang on different instances of the server. */
export function rooms(db, { who }, inst) {
  const lines = new Map(), known = new Map(); // player -> { ws, code }; code -> room as last read
  const read = async code => { const at = Date.now(), r = await db.one('select * from rooms where code = $1', [code]); if (!r) { known.delete(code); return null; } const m = await db.q('select m.player id, m.inst, p.name, p.char, p.skin, p.rp, p.xp from members m join players p on p.id = m.player where m.room = $1 order by m.came, m.player', [code]); const room = { ...r, at, cast: r.cast_, members: m }; known.set(code, room); return room; };
  const face = r => ({ t: 'room', code: r.code, host: r.host, epoch: r.epoch, state: r.state, opts: r.opts, cast: r.state === 'play' ? r.cast : null, people: r.members.map(m => ({ id: m.id, name: m.name, char: m.char, skin: m.skin, rp: m.rp, xp: m.xp, on: !!m.inst })) });
  const give = (id, text) => { const l = lines.get(id); if (l && l.ws.readyState === 1) l.ws.send(text); };
  /** to some people of a room, wherever their lines are */
  const spread = (room, ids, text) => { const far = new Map(); for (const id of ids) { if (lines.has(id)) { give(id, text); continue; } const i = room.members.find(m => m.id === id)?.inst; if (i && i !== inst) far.set(i, [...(far.get(i) || []), id]); } for (const [i, list] of far) db.tell(i, `g${list.join()}|${text}`).catch(e => console.error('tell:', e.message)); };
  const news = async code => { const before = known.get(code), r = await read(code), far = new Set([...(before?.members || []), ...(r?.members || [])].map(m => m.inst).filter(i => i && i !== inst)); for (const i of far) db.tell(i, `r${code}`).catch(e => console.error('tell:', e.message)); show(code, r); return r; };
  const show = (code, r) => { const text = r && JSON.stringify(face(r)); for (const [id, l] of lines) if (l.code === code) { const m = r?.members.find(m => m.id === id); if (m?.inst && m.inst !== inst && l.at < r.at) { lines.delete(id); l.ws.close(4002, 'again'); } else if (m) give(id, text); else { give(id, '{"t":"out"}'); l.ws.close(4001, 'out'); lines.delete(id); } } };
  const hear = async text => { if (text[0] === 'r') { const code = text.slice(1); show(code, await read(code)); } else if (text[0] === 'g') { const k = text.indexOf('|'); for (const id of text.slice(1, k).split(',')) give(id, text.slice(k + 1)); } };
  const out = async (id, code) => {
    await db.q('delete from members where room = $1 and player = $2', [code, id]); await db.q('update players set room = null where id = $1 and room = $2', [id, code]); const left = await db.q('select player from members where room = $1 order by (inst is null), came, player', [code]);
    if (!left.length) { await db.q('delete from rooms where code = $1', [code]); known.delete(code); return; } await db.q("update rooms set host = $2, epoch = epoch + 1 where code = $1 and host = $3", [code, left[0].player, id]); await news(code);
  };
  return {
    lines, hear,
    async open(b) { const me = await who(b.token); if (me.room) await out(me.id, me.room); await db.q("delete from rooms where used < now() - interval '3 hours'"); for (let i = 0; i < 8; i++) { const code = newCode(), r = await db.one('insert into rooms (code, host, opts) values ($1, $2, $3) on conflict do nothing returning code', [code, me.id, opts(b.opts)]); if (!r) continue; await db.q('insert into members (room, player) values ($1, $2)', [code, me.id]); await db.q('update players set room = $2 where id = $1', [me.id, code]); return { code }; } throw new Refuse('busy', 503); },
    async join(b) {
      const me = await who(b.token), code = String(b.code || '').toUpperCase().trim(), r = await read(code); if (!r) throw new Refuse('noroom', 404); if (r.members.some(m => m.id === me.id)) return { code }; if (r.opts.v !== String(b.v || '')) throw new Refuse('version', 409); if (r.state === 'play') throw new Refuse('playing', 409); if (me.room) await out(me.id, me.room);
      const got = await db.one(`insert into members (room, player) select $1, $2 where (select count(*) from members where room = $1) < ${SIZE} and exists (select 1 from rooms where code = $1 for update) returning room`, [code, me.id]); if (!got) throw new Refuse('full', 409); await db.q('update players set room = $2 where id = $1', [me.id, code]); await news(code); return { code };
    },
    async quit(b) { const me = await who(b.token); if (me.room) await out(me.id, me.room); return {}; },
    /** a line of one person: the first message says who it is */
    line(ws) {
      let me = null, code = null; const late = setTimeout(() => { if (!me) ws.close(4000, 'who'); }, 8000); let n = 0, since = Date.now(), queue = Promise.resolve();
      const control = async b => {
        if (b.t === 'in') { if (me) return; const p = await who(b.token); if (!p.room) { ws.send('{"t":"out"}'); return ws.close(4001, 'out'); } await db.listen(hear); const old = lines.get(p.id); me = p; code = p.room; const l = { ws, code, at: Infinity }; lines.set(p.id, l); if (old && old.ws !== ws) old.ws.close(4002, 'again'); await db.q('update members set inst = $3 where room = $1 and player = $2', [code, p.id, inst]); l.at = Date.now(); await db.q('update rooms set used = now() where code = $1', [code]); await news(code); return; }
        if (!me) return; const r = known.get(code); if (!r) return;
        if (b.t === 'opts' && r.host === me.id && r.state === 'wait') { await db.q('update rooms set opts = $2 where code = $1 and host = $3', [code, { ...opts(b.opts), v: r.opts.v }, me.id]); await news(code); }
        else if (b.t === 'start' && r.host === me.id && r.state === 'wait') { const now = await read(code), cast = { seed: crypto.randomInt(1e9), n: crypto.randomInt(1e9), people: now.members.filter(m => m.inst).map(({ id, name, char, skin }) => ({ id, name, char, skin })) }; await db.q("update rooms set state = 'play', cast_ = $2, epoch = epoch + 1, used = now() where code = $1 and state = 'wait'", [code, cast]); await news(code); }
        else if (b.t === 'over' && r.host === me.id && r.state === 'play') { await db.q("update rooms set state = 'wait', cast_ = null where code = $1", [code]); await news(code); }
        // the host is silent (or steps down): whoever says so first takes over, and only once for each host
        else if (b.t === 'claim' && r.state === 'play' && r.cast?.people.some(p => p.id === me.id)) { const ok = await db.one("update rooms set host = $2, epoch = epoch + 1 where code = $1 and epoch = $3 and state = 'play' returning code", [code, me.id, Number(b.epoch) || 0]); if (ok) await news(code); else show(code, await read(code)); }
        // 'yield': the phone of the host sleeps; 'left': somebody went back to the lobby; 'back': and in again
        else if (['yield', 'left', 'back'].includes(b.t) && r.state === 'play') {
          const at = r.cast.people.findIndex(p => p.id === me.id); if (at < 0) return; if (b.t !== 'yield') await db.q("update rooms set cast_ = jsonb_set(cast_, array['people', $2::text, 'left'], $3::jsonb) where code = $1 and state = 'play'", [code, String(at), JSON.stringify(b.t === 'left')]);
          if (b.t !== 'back') { const now = await read(code); if (now?.state === 'play' && now.host === me.id) { const next = now.cast.people.find(p => p.id !== me.id && !p.left && now.members.some(m => m.id === p.id && m.inst)); if (next) await db.q('update rooms set host = $2, epoch = epoch + 1 where code = $1', [code, next.id]); else if (b.t === 'left') await db.q("update rooms set state = 'wait', cast_ = null where code = $1", [code]); } } await news(code);
        }
      };
      ws.on('message', (data, binary) => {
        if (binary) return; const now = Date.now(); if (now - since > 5000) { since = now; n = 0; } if (++n > 400) return ws.close(4003, 'much'); const s = data.toString();
        if (s[0] === '{') { let b; try { b = JSON.parse(s); } catch { return; } queue = queue.then(() => control(b)).catch(e => { if (e instanceof Refuse) { try { ws.send(JSON.stringify({ t: 'no', why: e.message })); } catch { /* gone */ } if (!me) ws.close(4000, 'who'); } else { console.error('line:', e.message); ws.close(1011, 'server'); } }); return; }
        if (s === 'p') return ws.send('p'); if (!me) return; const r = known.get(code); if (!r || r.state !== 'play') return; const cast = r.cast.people, seat = cast.findIndex(p => p.id === me.id); if (seat < 0) return;
        if (s[0] === 'h') { if (r.host !== me.id) spread(r, [r.host], `h${seat}|${s.slice(1)}`); } else if (r.host !== me.id) return; else if (s[0] === 'a') spread(r, cast.filter(p => p.id !== me.id).map(p => p.id), s); else if (s[0] === 'o') { const k = s.indexOf('|'), to = cast[+s.slice(1, k)]; if (to && to.id !== me.id) spread(r, [to.id], 'a' + s.slice(k + 1)); }
      });
      ws.on('close', () => { clearTimeout(late); queue.then(async () => { if (!me || lines.get(me.id)?.ws !== ws) return; lines.delete(me.id); await db.q('update members set inst = null where room = $1 and player = $2 and inst = $3', [code, me.id, inst]); if (known.has(code)) await news(code); if (!lines.size) { known.clear(); await db.deaf(); } }).catch(e => console.error('close:', e.message)); }); ws.on('error', () => {});
    },
  };
}
