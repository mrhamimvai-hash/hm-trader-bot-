import crypto from 'node:crypto';
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex'), secret = () => crypto.randomBytes(32).toString('base64url');
export class Refuse extends Error { constructor(why, code = 400) { super(why); this.code = code; } }
const CHARS = ['neel', 'shuvro'], SKINS = ['std', 'bagh', 'padma', 'agun'], num = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
/** the same rule as in the game: nothing that could be read as HTML */
export const cleanName = n => [...String(n ?? '').replace(/<[^>]*>|[<>&"'`\\\p{C}]/gu, '').trim().replace(/\s+/g, ' ')].slice(0, 14).join('').trim();
const ID = /^\d{10}$/, newId = () => String(crypto.randomInt(1e9, 1e10 - 1)).padStart(10, '1'), PROF = 24000;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', plain = k => String(k ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const looks = b => ({ char: CHARS.includes(b.char) ? b.char : 'neel', skin: SKINS.includes(b.skin) ? b.skin : 'std', rp: num(b.rp, 1e6), xp: num(b.xp, 1e8) });

export function people(db) {
  const who = async token => { if (typeof token !== 'string' || token.length < 20) throw new Refuse('login', 401); const p = await db.one('select p.* from sessions s join players p on p.id = s.player where s.hash = $1', [sha(token)]); if (!p) throw new Refuse('login', 401); return p; };
  const session = async id => { const token = secret(); await db.q('insert into sessions (hash, player) values ($1, $2)', [sha(token), id]); return token; };
  const create = async b => { const name = cleanName(b.name); if (!name) throw new Refuse('name'); const l = looks(b); for (let i = 0; i < 8; i++) { const id = i === 0 && ID.test(b.id) ? b.id : newId(), r = await db.one('insert into players (id, name, char, skin, rp, xp) values ($1, $2, $3, $4, $5, $6) on conflict do nothing returning id', [id, name, l.char, l.skin, l.rp, l.xp]); if (r) return r.id; } throw new Refuse('busy', 503); };
  const ways = async id => (await db.q("select way from logins where player = $1 and way <> 'code' order by way", [id])).map(r => r.way);
  const card = p => ({ id: p.id, name: p.name, char: p.char, rp: p.rp, xp: p.xp, on: !!p.on, room: p.on ? p.room : null });
  return {
    who,
    async guest(b) { const id = await create(b); return { id, token: await session(id), ways: [] }; },
    /** the login page has checked with Google or Facebook who this is; the code goes back to the phone that asked */
    async code({ way, sub, name }, challenge) { if (!/^[0-9a-f]{64}$/.test(challenge || '')) throw new Refuse('challenge'); const code = secret(); await db.q("delete from codes where made < now() - interval '10 minutes'"); await db.q('insert into codes (hash, challenge, way, sub, name) values ($1, $2, $3, $4, $5)', [sha(code), challenge, way, sub, cleanName(name)]); return code; },
    async enter(b) {
      const c = await db.one("delete from codes where hash = $1 and challenge = $2 and made > now() - interval '10 minutes' returning *", [sha(b.code), sha(b.secret)]); if (!c) throw new Refuse('code', 401);
      const had = await db.one('select player from logins where way = $1 and sub = $2', [c.way, c.sub]); let id = had?.player;
      if (!id) { const me = b.token ? await who(b.token).catch(() => null) : null; if (me && !(await ways(me.id)).includes(c.way)) id = me.id; else id = await create({ ...b, id: undefined, name: cleanName(b.name) || c.name || 'Player' }); await db.q('insert into logins (way, sub, player) values ($1, $2, $3) on conflict do nothing', [c.way, c.sub, id]); id = (await db.one('select player from logins where way = $1 and sub = $2', [c.way, c.sub])).player; }
      const p = await db.one('select * from players where id = $1', [id]); return { id, name: p.name, char: p.char, token: await session(id), ways: await ways(id), prof: had ? p.prof : null, known: !!had };
    },
    /** a secret code to write down: it opens this account on another phone. A new one takes the place of the old one, and only its hash is kept */
    async key(b) { const me = await who(b.token), k = Array.from({ length: 16 }, () => ABC[crypto.randomInt(ABC.length)]).join(''); await db.q("with gone as (delete from logins where way = 'code' and player = $2) insert into logins (way, sub, player) values ('code', $1, $2)", [sha(k), me.id]); return { key: k.match(/.{4}/g).join('-') }; },
    async back(b) { const k = plain(b.key), p = k.length === 16 && await db.one("select p.* from logins l join players p on p.id = l.player where l.way = 'code' and l.sub = $1", [sha(k)]); if (!p) throw new Refuse('key', 401); return { id: p.id, name: p.name, char: p.char, token: await session(p.id), ways: await ways(p.id), prof: p.prof, known: true }; },
    async leave(b) { await db.q('delete from sessions where hash = $1', [sha(b.token)]); return {}; },
    async erase(b) { const me = await who(b.token); await db.q('delete from players where id = $1', [me.id]); return {}; },
    async save(b) { const me = await who(b.token), prof = JSON.stringify(b.prof ?? null); if (prof.length > PROF) throw new Refuse('big'); const l = looks(b), name = cleanName(b.name) || me.name; await db.q('update players set prof = $2, name = $3, char = $4, skin = $5, rp = $6, xp = $7, seen = now() where id = $1', [me.id, prof, name, l.char, l.skin, l.rp, l.xp]); return {}; },
    /** I am here; who else is? */
    async beat(b) {
      const me = await who(b.token); await db.q('update players set seen = now() where id = $1', [me.id]); const rows = await db.q("select p.id, p.name, p.char, p.rp, p.xp, p.room, p.seen > now() - interval '45 seconds' as on, f.ok, f.a = $1 as mine from friends f join players p on p.id = case when f.a = $1 then f.b else f.a end where f.a = $1 or f.b = $1 order by p.name limit 200", [me.id]);
      const calls = await db.q("delete from calls c using players p where c.who = $1 and p.id = c.by_id returning c.room, p.id, p.name, c.made > now() - interval '90 seconds' as fresh", [me.id]);
      return { room: me.room, friends: rows.filter(r => r.ok).map(card), asks: rows.filter(r => !r.ok && !r.mine).map(card), sent: rows.filter(r => !r.ok && r.mine).map(r => ({ id: r.id, name: r.name })), calls: calls.filter(c => c.fresh).map(({ room, id, name }) => ({ room, id, name })) };
    },
    async ask(b) {
      const me = await who(b.token), id = String(b.id || '').replace(/\D/g, ''); if (id === me.id) throw new Refuse('self'); const p = await db.one('select id, name from players where id = $1', [id]); if (!p) throw new Refuse('nobody', 404);
      const n = await db.one('select count(*)::int n from friends where a = $1 or b = $1', [me.id]); if (n.n >= 200) throw new Refuse('full'); const back = await db.one('update friends set ok = true where a = $1 and b = $2 returning a', [id, me.id]); if (back) return { name: p.name, ok: true }; const r = await db.one('insert into friends (a, b) values ($1, $2) on conflict (a, b) do update set a = excluded.a returning ok', [me.id, id]); return { name: p.name, ok: r.ok };
    },
    async drop(b) { const me = await who(b.token); await db.q('delete from friends where (a = $1 and b = $2) or (a = $2 and b = $1)', [me.id, String(b.id)]); return {}; },
    async call(b) { const me = await who(b.token); if (!me.room) throw new Refuse('room'); if (!(await db.one('select 1 from friends where ok and ((a = $1 and b = $2) or (a = $2 and b = $1))', [me.id, String(b.id)]))) throw new Refuse('friend'); await db.q('insert into calls (who, by_id, room) values ($1, $2, $3) on conflict (who, by_id) do update set room = excluded.room, made = now()', [String(b.id), me.id, me.room]); return {}; },
  };
}
