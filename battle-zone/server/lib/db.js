import pg from 'pg';
/** everything that has to outlive a function: people, friends, rooms */
const TABLES = `
create table if not exists players (id text primary key, name text not null, char text not null default 'neel', skin text not null default 'std', rp int not null default 0, xp int not null default 0, prof jsonb, room text, seen timestamptz not null default now(), made timestamptz not null default now());
create table if not exists sessions (hash text primary key, player text not null references players on delete cascade, made timestamptz not null default now());
create table if not exists logins (way text not null, sub text not null, player text not null references players on delete cascade, primary key (way, sub));
create table if not exists codes (hash text primary key, challenge text not null, way text not null, sub text not null, name text, made timestamptz not null default now());
create table if not exists friends (a text not null references players on delete cascade, b text not null references players on delete cascade, ok boolean not null default false, made timestamptz not null default now(), primary key (a, b));
create table if not exists calls (who text not null references players on delete cascade, by_id text not null references players on delete cascade, room text not null, made timestamptz not null default now(), primary key (who, by_id));
create table if not exists rooms (code text primary key, host text not null, epoch int not null default 1, state text not null default 'wait', opts jsonb not null default '{}', cast_ jsonb, made timestamptz not null default now(), used timestamptz not null default now());
create table if not exists members (room text not null references rooms on delete cascade, player text not null references players on delete cascade, inst text, came timestamptz not null default clock_timestamp(), primary key (room, player));
create index if not exists friends_b on friends (b);
create index if not exists members_player on members (player);`;
export function openDb({ url, direct = url, id }) {
  const pool = new pg.Pool({ connectionString: url, max: 4, idleTimeoutMillis: 20000 }); pool.on('error', e => console.error('db pool:', e.message)); let made = null, ear = null, opening = null, posting = false; const post = [];
  const q = async (text, args = []) => { made ||= pool.query(TABLES).catch(e => { made = null; throw e; }); await made; return (await pool.query(text, args)).rows; };
  return {
    q, one: async (text, args) => (await q(text, args))[0] || null,
    /** hear what other instances of the server tell this one */
    listen(hear) {
      if (ear || opening) return opening; return (opening = (async () => { const c = new pg.Client({ connectionString: direct, keepAlive: true }), parts = new Map(); c.on('error', () => { ear = null; }); c.on('end', () => { ear = null; }); c.on('notification', n => { const m = /^(\w+) (\d+) (\d+) ([^]*)$/.exec(n.payload); if (!m) return; const [, key, k, of, text] = m; if (+of === 1) return hear(text); const p = parts.get(key) || []; p[+k] = text; if (p.filter(s => s !== undefined).length === +of) { parts.delete(key); hear(p.join('')); } else { parts.set(key, p); if (parts.size > 50) parts.delete(parts.keys().next().value); } }); await c.connect(); await c.query(`listen "i_${id}"`); ear = c; })().finally(() => { opening = null; }));
    },
    get heard() { return !!ear; },
    /** a message for another instance; Postgres takes 8000 bytes at once. One statement at a time, so that the order stays; what comes meanwhile goes together with the next one */
    async tell(inst, text) {
      const key = Math.random().toString(36).slice(2, 10), bits = Buffer.byteLength(text) < 7800 ? [text] : text.match(/[^]{1,2500}/g); bits.forEach((b, k) => post.push([`i_${inst}`, `${key} ${k} ${bits.length} ${b}`])); if (posting) return; posting = true;
      try { while (post.length) { const now = post.splice(0, 200); await pool.query('select pg_notify(x.c, x.t) from unnest($1::text[], $2::text[]) with ordinality as x(c, t, n) order by x.n', [now.map(q => q[0]), now.map(q => q[1])]); } } finally { posting = false; }
    },
    async deaf() { const c = ear; ear = null; await c?.end().catch(() => {}); }, async close() { await this.deaf(); await pool.end(); },
  };
}
