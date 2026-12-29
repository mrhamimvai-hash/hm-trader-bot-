const enc = new TextEncoder();
export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const sha = async s =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
export const randomToken = (bytes = 24) =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
export function randomFrom(chars, n) {
  let out = '';
  const limit = 256 - (256 % chars.length);
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < limit && out.length < n) out += chars[b % chars.length];
  return out;
}
export async function sameSecret(a, b) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

// key-এর জন্য windowMs সময়ে max বার পর্যন্ত। আগে গুনে রাখি, তাই একসাথে অনেক চেষ্টা করেও পার পাওয়া যায় না
export async function limit(db, key, max, windowMs, message) {
  const now = Date.now();
  const [, , r] = await db.batch([
    db.prepare(`DELETE FROM attempts WHERE at < ?`).bind(now - 86400000),
    db.prepare(`INSERT INTO attempts VALUES(?,?)`).bind(key, now),
    db.prepare(`SELECT count(*) n FROM attempts WHERE key=? AND at > ?`).bind(key, now - windowMs),
  ]);
  if (r.results[0].n > max) throw new HttpError(429, message);
}
export const clearLimit = (db, key) => db.prepare(`DELETE FROM attempts WHERE key=?`).bind(key).run();

const COOKIE = { admin: 'kl_admin', rider: 'kl_rider' };
const DAYS = { admin: 14, rider: 30 };
export async function startSession(db, role, riderId, secure) {
  const token = randomToken(32), age = DAYS[role] * 86400;
  await db.batch([
    db.prepare(`DELETE FROM sessions WHERE expires < ?`).bind(Date.now()),
    db.prepare(`INSERT INTO sessions VALUES(?,?,?,?)`).bind(await sha(token), role, riderId, Date.now() + age * 1000),
  ]);
  return cookie(role, token, age, secure);
}
const cookie = (role, v, age, secure) =>
  `${COOKIE[role]}=${v}; Path=/api/${role}; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
const readCookie = (req, role) =>
  (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE[role] + '='))?.slice(COOKIE[role].length + 1);
export async function getSession(req, db, role) {
  const t = readCookie(req, role);
  const s = t && await db.prepare(`SELECT * FROM sessions WHERE hash=? AND role=? AND expires>?`).bind(await sha(t), role, Date.now()).first();
  if (!s) throw new HttpError(401, 'আবার লগইন করুন');
  return s;
}
export async function endSession(req, db, role, secure) {
  const t = readCookie(req, role);
  if (t) await db.prepare(`DELETE FROM sessions WHERE hash=?`).bind(await sha(t)).run();
  return cookie(role, '', 0, secure);
}
