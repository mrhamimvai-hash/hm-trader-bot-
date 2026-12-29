import { init, getRules, getSetting, setSetting } from './db.js';
import { HttpError, sha, randomToken, randomFrom, sameSecret, limit, clearLimit, startSession, getSession, endSession } from './security.js';
import { serveAsset } from './assets.js';
import { quote, openSlots, validQty, normPhone, normAnyPhone, toEnDigits, dhakaDate, DAY } from '../public/logic.js';

const bad = (m, extra) => { throw new HttpError(400, m, extra); };
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const text = (v, max, name, required = true) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) bad(`${name} লিখুন`);
  if (s.length > max) bad(`${name} একটু ছোট করে লিখুন`);
  return s;
};
const int = (v, name, max = 1e6) => {
  if (!Number.isInteger(v) || v < 0 || v > max) bad(`${name} ঠিক নেই`);
  return v;
};
const num = (v, name, max) => {
  if (typeof v !== 'number' || !(v >= 0 && v <= max)) bad(`${name} ঠিক নেই`);
  return v;
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (!/^\/(api|img)\//.test(url.pathname)) return serveAsset(req);
    try {
      if (req.method !== 'GET') {
        // অন্য সাইট থেকে লুকিয়ে পাঠানো অনুরোধ ঠেকায়
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin) throw new HttpError(403, 'অনুমতি নেই');
      }
      await init(env.DB);
      const c = { req, env, ctx, url, db: env.DB, secure: url.protocol === 'https:', ip: req.headers.get('cf-connecting-ip') || 'local' };
      for (const [method, pattern, role, fn] of ROUTES) {
        const m = method === req.method && url.pathname.match(pattern);
        if (!m) continue;
        if (role) c.session = await getSession(req, c.db, role);
        if (role === 'rider') {
          c.rider = await c.db.prepare(`SELECT id,name FROM riders WHERE id=? AND active=1`).bind(c.session.rider_id).first();
          if (!c.rider) throw new HttpError(401, 'আবার লগইন করুন');
        }
        const out = await fn(c, ...m.slice(1));
        return out instanceof Response ? out : json(out ?? { ok: true });
      }
      throw new HttpError(404, 'পাওয়া যায়নি');
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status);
      console.error(e);
      return json({ error: 'সমস্যা হয়েছে, একটু পর আবার চেষ্টা করুন' }, 500);
    }
  },
};

async function body(c) {
  if (!(c.req.headers.get('content-type') || '').startsWith('application/json')) throw new HttpError(415, 'ভুল অনুরোধ');
  const raw = await c.req.text();
  if (raw.length > 60000) throw new HttpError(413, 'অনেক বড় অনুরোধ');
  let b;
  try { b = JSON.parse(raw); } catch { bad('ভুল অনুরোধ'); }
  return b && typeof b === 'object' ? b : bad('ভুল অনুরোধ');
}
const all = async (stmt) => (await stmt.all()).results;

// ---------- কাস্টমার ----------
async function shop(c) {
  const r = await getRules(c.db);
  const [zones, products, reviews, packages] = await Promise.all([
    all(c.db.prepare(`SELECT id,village,para,charge,urgent FROM zones WHERE active=1 ORDER BY id`)),
    // দোকান খোলা থাকলে শুধু দাম মিলিয়ে নেওয়া পণ্য দেখাই
    all(c.db.prepare(`SELECT id,name,cat,emoji,unit,step,price,weight,photo,grp,img FROM products WHERE active=1 AND (checked=1 OR ?=0) ORDER BY id`).bind(r.open ? 1 : 0)),
    listReviews(c.db, 3),
    listPackages(c.db, true),
  ]);
  return { rules: r, zones, products, reviews, packages, slots: openSlots(Date.now(), r) };
}

const listPackages = async (db, onlyOn) => (await all(db.prepare(`SELECT * FROM packages WHERE active=1 OR ?=0 ORDER BY id`).bind(onlyOn ? 1 : 0))).map(p => ({ ...p, items: JSON.parse(p.items) }));

// ---------- রিভিউ: যার হাতে জিনিস পৌঁছেছে শুধু সে, প্রতি অর্ডারে একটা ----------
// সবাই দেখে নামের প্রথম অংশ আর গ্রাম। অ্যাডমিন লেখা লুকালেও তারা গড়ে থাকে, যাতে গড়টা সত্যি থাকে
async function listReviews(db, max) {
  const [sum, rows] = await Promise.all([
    db.prepare(`SELECT count(*) n, avg(stars) avg FROM reviews`).first(),
    all(db.prepare(`SELECT o.name,o.area,r.stars,r.text,r.reply,r.at FROM reviews r JOIN orders o ON o.id=r.order_id WHERE r.hidden=0 AND r.text<>'' ORDER BY r.at DESC LIMIT ?`).bind(max)),
  ]);
  return { n: sum.n, avg: sum.n ? Math.round(sum.avg * 10) / 10 : null, list: rows.map(({ name, area, ...r }) => ({ ...r, name: name.split(/\s+/)[0], village: area.split(',')[0] })) };
}
async function saveReview(c, token) {
  const b = await body(c), o = await byToken(c, token);
  if (o.status !== 'delivered') throw new HttpError(409, 'জিনিস পৌঁছানোর পর রিভিউ দিতে পারবেন');
  if (!Number.isInteger(b.stars) || b.stars < 1 || b.stars > 5) bad('কয়টা তারা দেবেন, বাছুন');
  const words = text(b.text, 500, 'কথা', false);
  await limit(c.db, `review:${o.id}`, 10, DAY, 'আজ অনেকবার বদলেছেন, কাল আবার চেষ্টা করুন');
  await c.db.prepare(`INSERT INTO reviews(order_id,stars,text,at) VALUES(?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET stars=excluded.stars,text=excluded.text,at=excluded.at`).bind(o.id, b.stars, words, Date.now()).run();
  c.ctx.waitUntil(telegram(c.db, `অর্ডার #${o.id}: ${b.stars} তারা\n${words}\n${c.url.origin}/admin`).catch(() => {}));
}
const adminReviews = async c => ({ ...(await listReviews(c.db, 0)), list: await all(c.db.prepare(`SELECT r.*,o.name,o.phone,o.area FROM reviews r JOIN orders o ON o.id=r.order_id ORDER BY r.at DESC LIMIT 200`)) });
async function adminReview(c, id) {
  const b = await body(c), run = [];
  if ('hidden' in b) run.push(c.db.prepare(`UPDATE reviews SET hidden=? WHERE order_id=?`).bind(b.hidden ? 1 : 0, Number(id)));
  if ('reply' in b) run.push(c.db.prepare(`UPDATE reviews SET reply=? WHERE order_id=?`).bind(text(b.reply, 500, 'উত্তর', false), Number(id)));
  if (run.length) await c.db.batch(run);
}

// ---------- লোকেশন: শুধু চলতি অর্ডারের জন্য থাকে, শেষ হলে মুছে যায় ----------
function readLoc(l) {
  const { lat, lng, acc } = l || {};
  if (![lat, lng, acc].every(Number.isFinite) || acc < 0) bad('লোকেশন ঠিক আসেনি, আবার চেষ্টা করুন');
  if (lat < 20.5 || lat > 26.7 || lng < 88 || lng > 92.7) bad('লোকেশন বাংলাদেশের বাইরে দেখাচ্ছে। যে বাড়িতে জিনিস যাবে, সেখান থেকে দিন');
  return [lat, lng, Math.min(Math.round(acc), 99999)];
}
const dropLoc = (db, id) => db.prepare(`DELETE FROM locations WHERE order_id=?`).bind(id);
async function setLoc(c, token) {
  const b = await body(c), o = await byToken(c, token);
  if (b.stop) { await dropLoc(c.db, o.id).run(); return; }
  const l = readLoc(b);
  // অর্ডার চলতি থাকলেই বসে, আর ৫ সেকেন্ডের কমে বারবার লেখে না
  const r = await c.db.prepare(`INSERT INTO locations SELECT id,?,?,?,? FROM orders WHERE id=? AND status IN ('new','confirmed','out')
    ON CONFLICT(order_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,acc=excluded.acc,at=excluded.at WHERE excluded.at-at>5000`).bind(...l, Date.now(), o.id).run();
  if (!r.meta.changes && !['new', 'confirmed', 'out'].includes(o.status)) throw new HttpError(409, 'এই অর্ডার শেষ হয়ে গেছে');
}

// ডেলিভারির লোকের জায়গা থাকে শুধু যতক্ষণ তার হাতে রাস্তায় থাকা অর্ডার আছে
const dropIdleSpots = db => db.prepare(`DELETE FROM rider_spots WHERE rider_id NOT IN (SELECT rider_id FROM orders WHERE status='out' AND rider_id IS NOT NULL)`);
async function riderSpot(c) {
  const b = await body(c);
  if (b.stop) { await c.db.prepare(`DELETE FROM rider_spots WHERE rider_id=?`).bind(c.rider.id).run(); return; }
  const r = await c.db.prepare(`INSERT INTO rider_spots SELECT ?1,?2,?3,?4,?5 WHERE EXISTS(SELECT 1 FROM orders WHERE rider_id=?1 AND status='out')
    ON CONFLICT(rider_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,acc=excluded.acc,at=excluded.at`).bind(c.rider.id, ...readLoc(b), Date.now()).run();
  if (!r.meta.changes) throw new HttpError(409, 'এখন রাস্তায় কোনো অর্ডার নেই');
}
const SPOT_FRESH = 10 * 60000;
const kmBetween = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.round(Math.hypot(x, y) * 63710) / 10; };

// ---------- উপহার: প্রতি N টা ডেলিভারি শেষ হলে একবার ডেলিভারি ফ্রি ----------
// নম্বর যাচাই হয় না, তাই শুধু নম্বর দিয়ে হিসাব দেখাই না: ওই নম্বরের পৌঁছানো অর্ডারের গোপন টোকেনও লাগে
const DONE_SQL = `(SELECT count(*) FROM orders WHERE phone=?1 AND status='delivered')`;
const USED_SQL = `(SELECT count(*) FROM free_rides f JOIN orders o ON o.id=f.order_id WHERE f.phone=?1 AND o.status<>'cancelled')`;
async function loyalty(db, phone, tokens, every) {
  const list = (Array.isArray(tokens) ? tokens : []).filter(t => typeof t === 'string').slice(0, 10);
  if (!every || !phone || !list.length) return null;
  const mine = await db.prepare(`SELECT token FROM orders WHERE phone=? AND status='delivered' AND token IN (${list.map(() => '?').join()}) LIMIT 1`).bind(phone, ...list).first();
  if (!mine) return null;
  const { done, used } = await db.prepare(`SELECT ${DONE_SQL} done, ${USED_SQL} used`).bind(phone).first();
  return { token: mine.token, every, step: done % every, free: Math.max(0, Math.floor(done / every) - used) };
}
async function myLoyalty(c) {
  const b = await body(c);
  return { loyal: await loyalty(c.db, normPhone(b.phone), b.tokens, (await getRules(c.db)).loyalEvery) };
}

async function placeOrder(c) {
  const b = await body(c), db = c.db, r = await getRules(db);
  if (!r.open) throw new HttpError(409, 'দোকান এখন বন্ধ, একটু পরে দেখুন');
  const name = text(b.name, 60, 'নাম');
  const phone = normPhone(b.phone) || bad('মোবাইল নম্বর ১১ সংখ্যার হতে হবে, যেমন ০১৭...');
  const address = text(b.address, 200, 'বাড়ির ঠিকানা');
  const note = text(b.note, 300, 'কথা', false);
  const zone = await db.prepare(`SELECT * FROM zones WHERE id=? AND active=1`).bind(Number(b.zone) || 0).first() || bad('গ্রাম ও পাড়া বাছুন');
  const slot = openSlots(Date.now(), r).find(s => s.id === b.slot);
  if (!slot) throw new HttpError(409, 'এই ডেলিভারির সময় শেষ, অন্য সময় বাছুন', { reload: true });

  let payerName = null, payerPhone = null;
  if (b.payer) {
    payerName = text(b.payer.name, 60, 'যিনি টাকা দেবেন তার নাম');
    payerPhone = normAnyPhone(b.payer.phone) || bad('যিনি টাকা দেবেন তার নম্বর দেশের কোডসহ লিখুন');
  }
  // দূর থেকে অন্যের বাড়ির জন্য দিলে নিজের লোকেশন ভুল পথ দেখাবে, তাই নিই না
  const loc = b.loc && !b.payer ? readLoc(b.loc) : null;
  const pay = b.pay;
  if (!(pay === 'cod' || ((pay === 'bkash' || pay === 'nagad') && r[pay]))) bad('টাকা দেওয়ার উপায় বাছুন');
  const trx = pay === 'cod' ? null : toEnDigits(b.trx).trim().toUpperCase();
  if (trx !== null && !/^[A-Z0-9]{8,14}$/.test(trx)) bad('TrxID ঠিক নেই, মেসেজ থেকে দেখে লিখুন');

  const want = Array.isArray(b.items) ? b.items : [], extra = Array.isArray(b.extra) ? b.extra : [];
  if (!want.length && !extra.length) bad('ব্যাগ খালি, আগে জিনিস বাছুন');
  if (want.length > 80 || extra.length > 20) bad('একবারে এত জিনিস নেওয়া যাচ্ছে না');
  if (new Set(want.map(w => w?.id)).size !== want.length) bad('একই জিনিস দুইবার আছে');
  const catalog = new Map((await all(db.prepare(`SELECT * FROM products WHERE active=1 AND checked=1`))).map(p => [p.id, p]));
  const lines = want.map(w => {
    const p = catalog.get(w?.id);
    if (!p) throw new HttpError(409, 'একটা জিনিস এখন আর নেই, ব্যাগ দেখে আবার দিন', { reload: true });
    if (!validQty(w.qty, p.step)) bad(`${p.name} এর পরিমাণ ঠিক নেই`);
    return { product_id: p.id, name: p.name, unit: p.unit, qty: w.qty, price: p.price, cost: p.cost, weight: p.weight };
  });
  for (const e of extra) lines.push({ product_id: null, name: text(e, 100, 'জিনিসের নাম'), unit: '', qty: 1, price: null, cost: null, weight: 0 });

  const gift = b.gift ? await loyalty(db, phone, [b.gift], r.loyalEvery) : null;
  const q = quote(lines, zone, slot.slot === 'urgent', r, gift?.free > 0);
  if (q.belowMin) bad(`কমপক্ষে ৳${r.minOrder} টাকার বাজার লাগবে`);
  if (b.total !== q.total) throw new HttpError(409, `দাম বদলেছে, এখন মোট ৳${q.total}। দেখে আবার অর্ডার দিন`, { reload: true });

  await limit(db, `order-ip:${c.ip}`, 40, 3600000, 'অনেক বেশি অর্ডার হয়েছে, ফোনে অর্ডার দিন');
  await limit(db, `order-phone:${phone}`, 6, DAY, 'এই নম্বর থেকে আজ অনেক অর্ডার হয়েছে, ফোনে কথা বলুন');

  const token = randomToken();
  const code = randomFrom('0123456789', 4);
  // অর্ডার আর তার জিনিস একসাথে ঢোকে, অর্ধেক অর্ডার থাকে না। একই উপহার দুই অর্ডারে লাগলে CHECK পুরোটা আটকায়
  await db.batch([
    db.prepare(`INSERT INTO orders(token,created_at,name,phone,area,address,zone_charge,zone_urgent,slot_date,slot,payer_name,payer_phone,pay_method,trx,note,subtotal,delivery,heavy,total,asked,code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(token, Date.now(), name, phone, `${zone.village}, ${zone.para}`, address, zone.charge, zone.urgent, slot.date, slot.slot, payerName, payerPhone, pay, trx, note, q.subtotal, q.delivery, q.heavy, q.total, q.total, code),
    ...lines.map(l => db.prepare(`INSERT INTO items(order_id,product_id,name,unit,qty,price,cost,weight) VALUES((SELECT id FROM orders WHERE token=?),?,?,?,?,?,?,?)`)
      .bind(token, l.product_id, l.name, l.unit, l.qty, l.price, l.cost, l.weight)),
    ...(loc ? [db.prepare(`INSERT INTO locations VALUES((SELECT id FROM orders WHERE token=?),?,?,?,?)`).bind(token, ...loc, Date.now())] : []),
    ...(q.gifted ? [db.prepare(`INSERT INTO free_rides SELECT id,?1,${DONE_SQL}/?2 > ${USED_SQL} FROM orders WHERE token=?3`).bind(phone, r.loyalEvery, token)] : []),
  ]).catch(e => { if (/CHECK/i.test(e.message)) throw new HttpError(409, 'ফ্রি ডেলিভারিটা আগেই ব্যবহার হয়েছে, দেখে আবার দিন', { reload: true }); throw e; });
  const { id } = await db.prepare(`SELECT id FROM orders WHERE token=?`).bind(token).first();
  c.ctx.waitUntil(telegram(db, `নতুন অর্ডার #${id}\n${zone.village}, ${zone.para}\n${lines.length} পদ, মোট ৳${q.total}${q.unpriced ? ' + দাম বসাতে হবে' : ''}\n${{ am: 'সকাল', pm: 'বিকাল', urgent: 'জরুরি!' }[slot.slot]} ${slot.date}\n${c.url.origin}/admin`).catch(e => console.error('telegram', e.message)));
  return { token, id };
}

async function telegram(db, message) {
  const t = await getSetting(db, 'telegram');
  if (!t?.token || !t?.chat) return false;
  const res = await fetch(`https://api.telegram.org/bot${t.token}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: t.chat, text: message }),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}`);
  return true;
}

const byToken = async (c, token) =>
  await c.db.prepare(`SELECT * FROM orders WHERE token=?`).bind(token).first() || (() => { throw new HttpError(404, 'অর্ডার পাওয়া যায়নি'); })();

async function track(c, token) {
  const o = await byToken(c, token);
  const [items, rider, loc, spot, review] = await Promise.all([
    all(c.db.prepare(`SELECT product_id,name,unit,qty,price FROM items WHERE order_id=? ORDER BY id`).bind(o.id)),
    o.rider_id ? c.db.prepare(`SELECT name,phone,photo FROM riders WHERE id=?`).bind(o.rider_id).first() : null,
    c.db.prepare(`SELECT lat,lng,at FROM locations WHERE order_id=?`).bind(o.id).first(),
    o.status === 'out' && o.rider_id ? c.db.prepare(`SELECT lat,lng,at FROM rider_spots WHERE rider_id=? AND at>?`).bind(o.rider_id, Date.now() - SPOT_FRESH).first() : null,
    c.db.prepare(`SELECT stars,text,reply FROM reviews WHERE order_id=?`).bind(o.id).first(),
  ]);
  const live = o.status === 'confirmed' || o.status === 'out';
  const { id, name, area, slot_date, slot, subtotal, delivery, heavy, total, status, pay_method, paid } = o;
  return {
    id, name, area, slot_date, slot, subtotal, delivery, heavy, total, status, pay_method, paid, items, review,
    code: live || status === 'new' ? o.code : null,
    rider: live && rider ? { name: rider.name, phone: rider.phone, photo: !!rider.photo } : null,
    spot: spot ? { ...spot, km: loc ? kmBetween(spot, loc) : null } : null, // শুধু রাস্তায় থাকা অবস্থায়
    from: o.payer_name || null, // দূর থেকে কে দিয়েছেন, বাড়ির লোক যেন চিনতে পারে
    loc_at: loc?.at || null, // কখন দিয়েছে শুধু এটুকু, জায়গাটা এখানে দেখাই না
  };
}
async function trackRiderPhoto(c, token) {
  const o = await byToken(c, token);
  if (!o.rider_id || !['confirmed', 'out'].includes(o.status)) throw new HttpError(404, 'নেই');
  return photo(c, 'rider', o.rider_id, 'private, max-age=600');
}
async function cancelOwn(c, token) {
  const r = await c.db.prepare(`UPDATE orders SET status='cancelled', done_at=?, done_by='customer' WHERE token=? AND status='new'`).bind(Date.now(), token).run();
  if (!r.meta.changes) throw new HttpError(409, 'এখন আর বাতিল করা যাবে না, ফোন করুন');
  await c.db.prepare(`DELETE FROM locations WHERE order_id=(SELECT id FROM orders WHERE token=?)`).bind(token).run();
  c.ctx.waitUntil(telegram(c.db, `একটা অর্ডার কাস্টমার বাতিল করেছে\n${c.url.origin}/admin`).catch(() => {}));
}
async function photo(c, kind, id, cache) {
  const p = await c.db.prepare(`SELECT data FROM photos WHERE kind=? AND id=?`).bind(kind, Number(id)).first();
  if (!p) throw new HttpError(404, 'ছবি নেই');
  return new Response(new Uint8Array(p.data), { headers: { 'content-type': 'image/jpeg', 'cache-control': cache, 'x-content-type-options': 'nosniff' } });
}

// ---------- অ্যাডমিন ----------
async function adminLogin(c) {
  const { password } = await body(c), real = c.env.ADMIN_PASSWORD || '';
  if (real.length < 10) throw new HttpError(503, 'Cloudflare-এ ADMIN_PASSWORD কমপক্ষে ১০ অক্ষরের দিন');
  const key = `admin:${c.ip}`;
  await limit(c.db, key, 5, 15 * 60000, 'অনেকবার ভুল হয়েছে, ১৫ মিনিট পর চেষ্টা করুন');
  if (typeof password !== 'string' || !await sameSecret(password, real)) throw new HttpError(401, 'পাসওয়ার্ড ভুল');
  await clearLimit(c.db, key);
  return json({ ok: true }, 200, { 'set-cookie': await startSession(c.db, 'admin', null, c.secure) });
}
const logout = role => async c => json({ ok: true }, 200, { 'set-cookie': await endSession(c.req, c.db, role, c.secure) });

async function adminData(c) {
  const [rules, products, zones, riders, tg, packages] = await Promise.all([
    getRules(c.db), all(c.db.prepare(`SELECT * FROM products ORDER BY id`)), all(c.db.prepare(`SELECT * FROM zones ORDER BY id`)),
    all(c.db.prepare(`SELECT id,name,phone,active,photo FROM riders ORDER BY id`)), getSetting(c.db, 'telegram'), listPackages(c.db, false),
  ]);
  return { rules, products, packages, zones, riders, telegramOn: !!(tg?.token && tg?.chat), today: dhakaDate(Date.now()) };
}

const isDate = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
async function adminOrders(c) {
  const date = c.url.searchParams.get('date');
  if (!isDate(date)) bad('তারিখ ঠিক নেই');
  // আগের দিনের ঝুলে থাকা অর্ডারও আজকের সাথে আসে, যাতে হারিয়ে না যায়
  const today = dhakaDate(Date.now());
  const where = date === today ? `(o.slot_date=?1 OR (o.slot_date<?1 AND o.status IN ('new','confirmed','out')))` : `o.slot_date=?1`;
  const [orders, items, upcoming] = await Promise.all([
    all(c.db.prepare(`SELECT o.*, EXISTS(SELECT 1 FROM free_rides f WHERE f.order_id=o.id) gift, (SELECT count(*) FROM free_rides f JOIN orders x ON x.id=f.order_id WHERE f.phone=o.phone AND x.status<>'cancelled') gifts_used, l.lat, l.lng, l.acc, l.at loc_at, (SELECT count(*) FROM orders x WHERE x.phone=o.phone AND x.status='delivered') past,
      (SELECT count(*) FROM orders x WHERE x.trx=o.trx AND x.id<>o.id) trx_dup FROM orders o LEFT JOIN locations l ON l.order_id=o.id WHERE ${where} ORDER BY o.area, o.id`).bind(date)),
    all(c.db.prepare(`SELECT i.* FROM items i JOIN orders o ON o.id=i.order_id WHERE ${where} ORDER BY i.id`).bind(date)),
    c.db.prepare(`SELECT count(*) n FROM orders WHERE status='new' AND slot_date>?`).bind(date).first(),
  ]);
  const map = new Map(orders.map(o => [o.id, { ...o, items: [] }]));
  for (const i of items) map.get(i.order_id)?.items.push(i);
  return { orders: [...map.values()], upcomingNew: upcoming.n };
}

const NEXT = { new: ['confirmed', 'cancelled'], confirmed: ['out', 'delivered', 'cancelled'], out: ['confirmed', 'delivered', 'cancelled'], delivered: [], cancelled: ['new'] };
async function adminOrder(c, id) {
  const b = await body(c), db = c.db;
  const o = await db.prepare(`SELECT * FROM orders WHERE id=?`).bind(Number(id)).first();
  if (!o) throw new HttpError(404, 'অর্ডার নেই');
  const closed = o.status === 'delivered' || o.status === 'cancelled';
  const run = [];
  if (b.items || 'gift' in b) {
    if (closed) throw new HttpError(409, 'শেষ হওয়া অর্ডার বদলানো যায় না');
    const gift = 'gift' in b ? !!b.gift : !!await db.prepare(`SELECT 1 FROM free_rides WHERE order_id=?`).bind(o.id).first();
    const items = await all(db.prepare(`SELECT * FROM items WHERE order_id=?`).bind(o.id));
    for (const e of Array.isArray(b.items) ? b.items : []) {
      const it = items.find(x => x.id === e.id) || bad('জিনিস মেলেনি');
      it.qty = num(e.qty, 'পরিমাণ', 200);
      it.price = e.price == null ? null : int(e.price, 'দাম');
      it.cost = e.cost == null ? null : int(e.cost, 'কেনা দাম');
      run.push(db.prepare(`UPDATE items SET qty=?,price=?,cost=? WHERE id=?`).bind(it.qty, it.price, it.cost, it.id));
    }
    const q = quote(items, { charge: o.zone_charge, urgent: o.zone_urgent }, o.slot === 'urgent', await getRules(db), gift);
    if (b.gift && !q.gifted) bad('এই অর্ডারে ডেলিভারি আগেই ফ্রি, বা জরুরি অর্ডার');
    if ('gift' in b) run.push(b.gift ? db.prepare(`INSERT OR IGNORE INTO free_rides VALUES(?,?,1)`).bind(o.id, o.phone) : db.prepare(`DELETE FROM free_rides WHERE order_id=?`).bind(o.id));
    run.push(db.prepare(`UPDATE orders SET subtotal=?,delivery=?,heavy=?,total=? WHERE id=?`).bind(q.subtotal, q.delivery, q.heavy, q.total, o.id));
  }
  if ('rider_id' in b) {
    if (closed) throw new HttpError(409, 'শেষ হওয়া অর্ডার বদলানো যায় না');
    if (b.rider_id !== null && !await db.prepare(`SELECT 1 FROM riders WHERE id=? AND active=1`).bind(Number(b.rider_id)).first()) bad('ডেলিভারির লোক বাছুন');
    run.push(db.prepare(`UPDATE orders SET rider_id=? WHERE id=?`).bind(b.rider_id, o.id));
  }
  if ('paid' in b) run.push(db.prepare(`UPDATE orders SET paid=? WHERE id=?`).bind(int(b.paid, 'টাকার পরিমাণ'), o.id));
  if (b.status) {
    if (!NEXT[o.status].includes(b.status)) throw new HttpError(409, 'এই অবস্থায় এটা করা যায় না, পাতা রিফ্রেশ করুন');
    if (['out', 'delivered'].includes(b.status) && await db.prepare(`SELECT 1 FROM items WHERE order_id=? AND price IS NULL AND qty>0`).bind(o.id).first())
      throw new HttpError(409, 'আগে লিখে দেওয়া জিনিসের দাম বসান');
    const done = ['delivered', 'cancelled'].includes(b.status);
    if (done) run.push(dropLoc(db, o.id));
    run.push(db.prepare(`UPDATE orders SET status=?,done_at=?,done_by=?,code_fails=0 WHERE id=? AND status=?`).bind(b.status, done ? Date.now() : null, done ? 'admin' : null, o.id, o.status));
  }
  if (run.length) await db.batch([...run, dropIdleSpots(db)]);
}

async function saveProduct(c, id) {
  const b = await body(c);
  const step = num(b.step, 'ধাপ', 50);
  if (step < 0.05) bad('ধাপ ঠিক নেই');
  const v = [text(b.name, 60, 'নাম'), text(b.cat, 30, 'বিভাগ'), text(b.emoji, 12, 'আইকন', false) || '🛒', text(b.unit, 15, 'একক'), step,
    int(b.price, 'বিক্রির দাম'), int(b.cost, 'কেনা দাম'), num(b.weight, 'ওজন', 100), b.active ? 1 : 0, text(b.grp ?? '', 40, 'দল', false)];
  if (id) await c.db.prepare(`UPDATE products SET name=?,cat=?,emoji=?,unit=?,step=?,price=?,cost=?,weight=?,active=?,grp=?,checked=1 WHERE id=?`).bind(...v, Number(id)).run();
  else id = (await c.db.prepare(`INSERT INTO products(name,cat,emoji,unit,step,price,cost,weight,active,grp,checked,img) VALUES(?,?,?,?,?,?,?,?,?,?,1,COALESCE((SELECT img FROM products WHERE grp=? AND grp<>'' AND img<>'' AND img NOT LIKE 'pk-%' AND img NOT LIKE 'mix-%' ORDER BY id LIMIT 1),''))`).bind(...v, v.at(-1)).run()).meta.last_row_id;
  return { id: Number(id) };
}
// এক পাতার সব দাম একসাথে: [[id, বিক্রি, কেনা, চালু], ...]। সেভ করা মানেই দোকানদার দাম দেখেছেন
async function savePrices(c) {
  const b = await body(c), list = Array.isArray(b.items) ? b.items : [];
  if (!list.length || list.length > 400) bad('কোনো দাম পাইনি');
  const rows = list.map(x => { const [id, price, cost, on] = Array.isArray(x) ? x : []; return { id: int(id, 'পণ্য', 1e9), price: int(price, 'বিক্রির দাম') || bad('বিক্রির দাম ০ রাখা যাবে না'), cost: int(cost, 'কেনা দাম'), on: on ? 1 : 0 }; });
  await c.db.prepare(`UPDATE products SET price=j.value->>'price', cost=j.value->>'cost', active=j.value->>'on', checked=1 FROM json_each(?) j WHERE products.id=j.value->>'id'`).bind(JSON.stringify(rows)).run();
}
async function savePackage(c, id) {
  const b = await body(c), items = Array.isArray(b.items) ? b.items : [];
  const name = text(b.name, 60, 'প্যাকেজের নাম'), note = text(b.note, 100, 'কথা', false);
  if (items.length < 2 || items.length > 40) bad('প্যাকেজে অন্তত ২টা জিনিস দিন');
  if (new Set(items.map(x => x?.[0])).size !== items.length) bad('একই জিনিস দুইবার আছে');
  const catalog = new Map((await all(c.db.prepare(`SELECT id,name,step FROM products`))).map(p => [p.id, p]));
  for (const x of items) {
    const p = catalog.get(x?.[0]) || bad('জিনিস মেলেনি');
    if (!validQty(x[1], p.step)) bad(`${p.name}: পরিমাণ ${p.step} করে বাড়ে, সেভাবে লিখুন`);
  }
  const v = [name, note, JSON.stringify(items.map(x => [x[0], x[1]])), b.active ? 1 : 0];
  if (id) await c.db.prepare(`UPDATE packages SET name=?,note=?,items=?,active=? WHERE id=?`).bind(...v, Number(id)).run();
  else await c.db.prepare(`INSERT INTO packages(name,note,items,active) VALUES(?,?,?,?)`).bind(...v).run();
}
async function saveZone(c, id) {
  const b = await body(c);
  const v = [text(b.village, 40, 'গ্রাম'), text(b.para, 60, 'পাড়া'), num(b.km, 'কিমি', 50), int(b.charge, 'চার্জ', 5000), int(b.urgent, 'জরুরি চার্জ', 5000), b.active ? 1 : 0];
  if (id) await c.db.prepare(`UPDATE zones SET village=?,para=?,km=?,charge=?,urgent=?,active=? WHERE id=?`).bind(...v, Number(id)).run();
  else await c.db.prepare(`INSERT INTO zones(village,para,km,charge,urgent,active) VALUES(?,?,?,?,?,?)`).bind(...v).run();
}
async function saveRider(c, id) {
  const b = await body(c);
  const v = [text(b.name, 60, 'নাম'), normPhone(b.phone) || bad('মোবাইল নম্বর ঠিক নেই'), b.active ? 1 : 0];
  let code;
  if (id) await c.db.prepare(`UPDATE riders SET name=?,phone=?,active=? WHERE id=?`).bind(...v, Number(id)).run();
  else id = (await c.db.prepare(`INSERT INTO riders(name,phone,active) VALUES(?,?,?)`).bind(...v).run()).meta.last_row_id;
  if (b.newCode) {
    code = randomFrom('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 10);
    await c.db.prepare(`UPDATE riders SET code_hash=? WHERE id=?`).bind(await sha(code), Number(id)).run();
  }
  if (b.newCode || !b.active) await c.db.prepare(`DELETE FROM sessions WHERE rider_id=?`).bind(Number(id)).run();
  return { id: Number(id), code };
}
async function savePhoto(c, kind, id) {
  const table = kind === 'product' ? 'products' : 'riders';
  const buf = await c.req.arrayBuffer(), head = new Uint8Array(buf.slice(0, 3));
  if (c.req.headers.get('content-type') !== 'image/jpeg' || !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) bad('শুধু ছবি দেওয়া যাবে');
  if (buf.byteLength > 300000) bad('ছবি অনেক বড়');
  if (!await c.db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).bind(Number(id)).first()) bad('আগে সেভ করুন');
  await c.db.batch([
    c.db.prepare(`INSERT INTO photos VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data`).bind(kind, Number(id), buf),
    c.db.prepare(`UPDATE ${table} SET photo=? WHERE id=?`).bind(Date.now(), Number(id)),
  ]);
}
async function saveSettings(c) {
  const b = await body(c), r = await getRules(c.db), n = { ...r };
  for (const k of ['open', 'urgentOn']) if (k in b) n[k] = !!b[k];
  for (const k of ['minOrder', 'freeOver', 'heavyKg', 'heavyFee', 'loyalEvery']) if (k in b) n[k] = int(b[k], 'সংখ্যা', 100000);
  for (const k of ['amTime', 'amCutoff', 'pmTime', 'pmCutoff', 'urgentFrom', 'urgentTo']) if (k in b) n[k] = /^([01]\d|2[0-3]):[0-5]\d$/.test(b[k]) ? b[k] : bad('সময় ঠিক নেই');
  if ('phone' in b) n.phone = normPhone(b.phone) || bad('অর্ডারের নম্বর ঠিক নেই');
  for (const k of ['bkash', 'nagad']) if (k in b) n[k] = b[k] ? normPhone(b[k]) || bad('bKash/Nagad নম্বর ঠিক নেই') : '';
  if ('notice' in b) n.notice = text(b.notice, 200, 'নোটিশ', false);
  if (n.open && !await c.db.prepare(`SELECT 1 FROM products WHERE active=1 AND checked=1`).first()) bad('আগে পণ্যের দাম মিলিয়ে সেভ করুন, তারপর দোকান খুলুন');
  await setSetting(c.db, 'rules', n);
}
async function saveTelegram(c) {
  const b = await body(c);
  if (!b.token) return void await setSetting(c.db, 'telegram', null);
  if (!/^\d+:[\w-]{30,}$/.test(b.token) || !/^-?\d+$/.test(String(b.chat))) bad('Bot token বা Chat ID ঠিক নেই');
  const old = await getSetting(c.db, 'telegram');
  await setSetting(c.db, 'telegram', { token: b.token, chat: String(b.chat) });
  try { await telegram(c.db, 'কি লাগবে: নোটিফিকেশন চালু হয়েছে'); }
  catch { await setSetting(c.db, 'telegram', old); bad('Telegram মেসেজ যায়নি। Bot-কে আগে Start দিন, তারপর নম্বর দুটো মিলিয়ে দেখুন'); }
}
const checkAll = c => c.db.prepare(`UPDATE products SET checked=1`).run().then(() => {});

async function report(c) {
  const from = c.url.searchParams.get('from'), to = c.url.searchParams.get('to');
  if (!isDate(from) || !isDate(to)) bad('তারিখ ঠিক নেই');
  const start = Date.parse(from + 'T00:00:00+06:00'), end = Date.parse(to + 'T00:00:00+06:00') + DAY;
  const days = await all(c.db.prepare(`SELECT date((o.done_at+21600000)/1000,'unixepoch') day, count(*) orders, sum(o.total) total, sum(o.delivery+o.heavy) delivery, sum(o.subtotal) goods, sum(coalesce(i.cost,0)) cost, sum(coalesce(i.nocost,0)) nocost
    FROM orders o LEFT JOIN (SELECT order_id, sum(round(cost*qty)) cost, sum(CASE WHEN cost IS NULL AND qty>0 THEN 1 ELSE 0 END) nocost FROM items GROUP BY order_id) i ON i.order_id=o.id
    WHERE o.status='delivered' AND o.done_at>=? AND o.done_at<? GROUP BY day ORDER BY day DESC`).bind(start, end));
  return { days };
}

// ---------- ডেলিভারির লোক ----------
async function riderLogin(c) {
  const { code } = await body(c), key = `rider:${c.ip}`;
  await limit(c.db, key, 8, 15 * 60000, 'অনেকবার ভুল হয়েছে, ১৫ মিনিট পর চেষ্টা করুন');
  const r = typeof code === 'string' && await c.db.prepare(`SELECT id FROM riders WHERE code_hash=? AND active=1`).bind(await sha(code.trim().toUpperCase())).first();
  if (!r) throw new HttpError(401, 'কোড ভুল');
  await clearLimit(c.db, key);
  return json({ ok: true }, 200, { 'set-cookie': await startSession(c.db, 'rider', r.id, c.secure) });
}
async function riderOrders(c) {
  const orders = await all(c.db.prepare(`SELECT id,name,phone,area,address,note,slot_date,slot,total,status,max(total-paid,0) due,code_fails,l.lat,l.lng,l.acc,l.at loc_at FROM orders LEFT JOIN locations l ON l.order_id=id WHERE rider_id=? AND status IN ('confirmed','out') ORDER BY slot_date,slot,area`).bind(c.rider.id));
  const items = await all(c.db.prepare(`SELECT i.order_id,i.name,i.unit,i.qty FROM items i JOIN orders o ON o.id=i.order_id WHERE o.rider_id=? AND o.status IN ('confirmed','out') AND i.qty>0`).bind(c.rider.id));
  return { rider: c.rider.name, orders: orders.map(o => ({ ...o, items: items.filter(i => i.order_id === o.id) })) };
}
async function riderOut(c, id) {
  if (await c.db.prepare(`SELECT 1 FROM items WHERE order_id=? AND price IS NULL AND qty>0`).bind(Number(id)).first()) throw new HttpError(409, 'সব জিনিসের দাম বসেনি, দোকানে ফোন দিন');
  const r = await c.db.prepare(`UPDATE orders SET status='out' WHERE id=? AND rider_id=? AND status='confirmed'`).bind(Number(id), c.rider.id).run();
  if (!r.meta.changes) throw new HttpError(409, 'অর্ডারটা বদলে গেছে, পাতা রিফ্রেশ করুন');
}
async function riderDeliver(c, id) {
  const code = toEnDigits((await body(c)).code).trim();
  // আগে চেষ্টা গুনি, পরে মেলাই। ৫ বার ভুল হলে শুধু অ্যাডমিন শেষ করতে পারবে
  const o = await c.db.prepare(`UPDATE orders SET code_fails=code_fails+1 WHERE id=? AND rider_id=? AND status='out' AND code_fails<5 RETURNING code,code_fails`).bind(Number(id), c.rider.id).first();
  if (!o) throw new HttpError(409, 'কোড বন্ধ হয়ে গেছে বা অর্ডার বদলেছে, দোকানে ফোন দিন');
  if (code !== o.code) throw new HttpError(400, `কোড মেলেনি, আর ${5 - o.code_fails} বার চেষ্টা করা যাবে`);
  await c.db.batch([c.db.prepare(`UPDATE orders SET status='delivered',done_at=?,done_by=? WHERE id=? AND status='out'`).bind(Date.now(), `rider:${c.rider.id}`, Number(id)), dropLoc(c.db, Number(id)), dropIdleSpots(c.db)]);
}

const T = '([\\w-]{32})';
const ROUTES = [
  ['GET', /^\/api\/shop$/, null, shop],
  ['POST', /^\/api\/orders$/, null, placeOrder],
  ['GET', new RegExp(`^/api/orders/${T}$`), null, track],
  ['GET', new RegExp(`^/api/orders/${T}/rider\\.jpg$`), null, trackRiderPhoto],
  ['POST', new RegExp(`^/api/orders/${T}/cancel$`), null, cancelOwn],
  ['POST', new RegExp(`^/api/orders/${T}/location$`), null, setLoc],
  ['POST', new RegExp(`^/api/orders/${T}/review$`), null, saveReview],
  ['POST', /^\/api\/loyalty$/, null, myLoyalty],
  ['GET', /^\/api\/reviews$/, null, c => listReviews(c.db, 50)],
  ['GET', /^\/api\/admin\/reviews$/, 'admin', adminReviews],
  ['POST', /^\/api\/admin\/reviews\/(\d+)$/, 'admin', adminReview],
  ['GET', /^\/img\/p\/(\d+)$/, null, (c, id) => photo(c, 'product', id, 'public, max-age=31536000, immutable')],
  ['POST', /^\/api\/admin\/login$/, null, adminLogin],
  ['POST', /^\/api\/admin\/logout$/, null, logout('admin')],
  ['GET', /^\/api\/admin\/data$/, 'admin', adminData],
  ['GET', /^\/api\/admin\/orders$/, 'admin', adminOrders],
  ['POST', /^\/api\/admin\/orders\/(\d+)$/, 'admin', adminOrder],
  ['POST', /^\/api\/admin\/prices$/, 'admin', savePrices],
  ['POST', /^\/api\/admin\/products(?:\/(\d+))?$/, 'admin', saveProduct],
  ['POST', /^\/api\/admin\/packages(?:\/(\d+))?$/, 'admin', savePackage],
  ['POST', /^\/api\/admin\/check-prices$/, 'admin', checkAll],
  ['POST', /^\/api\/admin\/zones(?:\/(\d+))?$/, 'admin', saveZone],
  ['POST', /^\/api\/admin\/riders(?:\/(\d+))?$/, 'admin', saveRider],
  ['POST', /^\/api\/admin\/photo\/(product|rider)\/(\d+)$/, 'admin', savePhoto],
  ['GET', /^\/api\/admin\/rider-photo\/(\d+)$/, 'admin', (c, id) => photo(c, 'rider', id, 'private, no-store')],
  ['POST', /^\/api\/admin\/settings$/, 'admin', saveSettings],
  ['POST', /^\/api\/admin\/telegram$/, 'admin', saveTelegram],
  ['GET', /^\/api\/admin\/report$/, 'admin', report],
  ['POST', /^\/api\/rider\/login$/, null, riderLogin],
  ['POST', /^\/api\/rider\/logout$/, null, logout('rider')],
  ['POST', /^\/api\/rider\/location$/, 'rider', riderSpot],
  ['GET', /^\/api\/rider\/orders$/, 'rider', riderOrders],
  ['POST', /^\/api\/rider\/orders\/(\d+)\/out$/, 'rider', riderOut],
  ['POST', /^\/api\/rider\/orders\/(\d+)\/deliver$/, 'rider', riderDeliver],
];
