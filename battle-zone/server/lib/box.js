import fs from 'node:fs'; import { Sandbox } from '@vercel/sandbox';
/** goes up by one with every change of the files that run in the box */
export const V = 2;
const NAME = 'final-rush-server', DIR = '/vercel/sandbox/app', DATA = '/vercel/sandbox/data', PORT = 3000, MIN = 60e3, FILES = ['box/main.mjs', 'lib/app.js', 'lib/db.js', 'lib/people.js', 'lib/rooms.js', 'lib/clerk.js'], nap = ms => new Promise(r => setTimeout(r, ms));
const PACK = JSON.stringify({ type: 'module', private: true, dependencies: { jose: '6.3.1', pg: '8.23.1', ws: '8.23.4' } }), E = process.env, here = new URL('../', import.meta.url);
/** finds the box, wakes it, puts the newest server into it and gives its address. One at a time in each instance */
let now = null, looking = null, box = null, longer = 0;
const alive = async b => { try { const r = await fetch(b.url + '/', { headers: { 'x-fr-key': b.key }, signal: AbortSignal.timeout(3000) }); return r.ok && r.headers.get('x-fr') === '1' ? await r.json() : null; } catch { return null; } };
const sh = async (s, line, sudo = false) => { const r = await s.runCommand({ cmd: 'bash', args: ['-c', line], sudo }); if (r.exitCode) throw new Error(`box: ${line.slice(0, 60)}: ${(await r.stderr()).slice(-400)}`); return r.stdout(); };
async function look() {
  const t = Date.now(), s = box = await Sandbox.getOrCreate({ name: NAME, resume: true, region: 'sin1', ports: [PORT], timeout: 15 * MIN, resources: { vcpus: 1 }, persistent: true, snapshotExpiration: 0, keepLastSnapshots: { count: 2 }, tags: { game: 'final-rush' } }); longer = 0;
  const url = s.domain(PORT), readKey = async () => (await s.readFileToBuffer({ path: DATA + '/key' }))?.toString().trim() || ''; let key = await readKey().catch(() => ''), b = { url, key }, is = key && await alive(b); if (is && is.v >= V) return b;
  const put = await sh(s, `cat ${DIR}/v 2>/dev/null || echo 0`); if (Number(put) < V) {
    await s.writeFiles([{ path: DIR + '/package.json', content: Buffer.from(PACK) }, ...FILES.map(f => ({ path: `${DIR}/${f}`, content: fs.readFileSync(new URL(f, here)) }))]);
    await sh(s, `cd ${DIR} && npm install --no-audit --no-fund --silent && (ls /usr/lib/postgresql/*/bin/initdb >/dev/null 2>&1 || (sudo apt-get update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq postgresql >/dev/null))`); await sh(s, `pkill -TERM -f '[b]ox/main.mjs'; for i in $(seq 40); do pgrep -f '[b]ox/main.mjs' >/dev/null || break; sleep .25; done; echo ${V} > ${DIR}/v`);
  }
  await s.runCommand({ cmd: 'bash', args: ['-c', `cd ${DIR} && exec node box/main.mjs ${DATA} ${PORT} >> ${DATA}.log 2>&1`], detached: true, env: { FR_V: String(V), ...(E.CLERK_SECRET_KEY ? { CLERK_PK: E.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || E.CLERK_PUBLISHABLE_KEY || '', CLERK_SK: E.CLERK_SECRET_KEY } : {}) } });
  for (let i = 0; i < 80; i++) { key ||= await readKey().catch(() => ''); b = { url, key }; if (key && await alive(b)) { console.log('box is up after', Date.now() - t, 'ms'); return b; } await nap(250); } throw new Error('box: did not come up: ' + (await sh(s, `tail -c 600 ${DATA}.log`).catch(() => '')));
}
export function find(again) { if (again) now = null; if (now) return now; return (looking ||= look().then(b => (now = Promise.resolve(b), b)).finally(() => { looking = null; })); }
/** somebody plays: the box stays awake for ten more minutes, up to what the plan allows */
export function used() { const t = Date.now(); if (!box || t < longer) return; longer = t + 5 * MIN; const left = (box.expiresAt?.getTime() || 0) - t; if (left < 10 * MIN) box.extendTimeout(10 * MIN).catch(e => console.log('box: no more time:', e.message)); }
