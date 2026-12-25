// The whole game server with its own database, for a small computer that sleeps when nobody plays (a Vercel Sandbox).
// Usage: node box/main.mjs <folder for data> <port>. Safe to start twice: the second one sees the first and leaves.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import http from 'node:http'; import { execFileSync } from 'node:child_process';
import { makeServer } from '../lib/app.js'; import { clerkCheck } from '../lib/clerk.js';
const home = path.resolve(process.argv[2] || 'data'), port = +process.argv[3] || 3000, pgPort = +process.env.PGPORT || 5433, E = process.env, data = home + '/pg', V = Number(E.FR_V) || 0; fs.mkdirSync(home, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'] }), bin = E.PG_BIN || `/usr/lib/postgresql/${fs.readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0]}/bin`;
const gate = http.createServer((q, r) => { r.writeHead(503); r.end(); }); // holds the port while the database wakes up, so that there is only one of us
gate.on('error', e => { console.log('already here:', e.code); process.exit(0); }); await new Promise(r => gate.listen(port, '0.0.0.0', r));
const keyFile = home + '/key'; if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 }); const key = fs.readFileSync(keyFile, 'utf8');
if (!fs.existsSync(data + '/PG_VERSION')) { fs.rmSync(data, { recursive: true, force: true }); run(`${bin}/initdb`, ['-D', data, '-U', 'fr', '-A', 'trust', '-E', 'UTF8', '--locale=C']); fs.appendFileSync(data + '/postgresql.conf', `\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\nmax_connections = 20\nshared_buffers = 64MB\n`); }
// after a sudden sleep the old mark of a running database may name some other program by now
const mark = data + '/postmaster.pid'; if (fs.existsSync(mark)) { let name = ''; try { name = fs.readFileSync(`/proc/${fs.readFileSync(mark, 'utf8').split('\n')[0]}/comm`, 'utf8').trim(); } catch { /* nobody has that number */ } if (name !== 'postgres') fs.rmSync(mark); }
let up = true; try { run(`${bin}/pg_ctl`, ['-D', data, 'status']); } catch { up = false; }
if (!up) run(`${bin}/pg_ctl`, ['-D', data, '-o', `-p ${pgPort}`, '-l', home + '/pg.log', '-w', '-t', '60', 'start']);
fs.writeFileSync(home + '/pid', String(process.pid)); const url = `postgres://fr@127.0.0.1:${pgPort}/postgres`, pk = E.CLERK_PK, clerk = pk && E.CLERK_SK ? clerkCheck({ pk, sk: E.CLERK_SK }) : null, s = makeServer({ url, check: clerk?.check, site: { login: clerk ? (E.LOGIN_WAYS || 'google,facebook').split(',') : [], pk: clerk ? pk : undefined, host: clerk?.host }, key, v: V });
await s.db.q('update members set inst = null'); // I am the only one: lines from before my sleep are gone
await new Promise(r => gate.close(r)); await new Promise(r => s.listen(port, '0.0.0.0', r)); console.log('box', V, 'on', port);
const bye = async () => { setTimeout(() => process.exit(1), 8000).unref(); try { await s.stop(); run(`${bin}/pg_ctl`, ['-D', data, '-m', 'fast', '-w', 'stop']); } finally { process.exit(0); } }; process.on('SIGTERM', bye); process.on('SIGINT', bye);
