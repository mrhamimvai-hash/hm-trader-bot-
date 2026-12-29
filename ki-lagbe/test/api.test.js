// আসল সার্ভার চালিয়ে পুরো পথ পরীক্ষা করে। আলাদা অস্থায়ী ডাটাবেস ব্যবহার করে।
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRODUCTS } from '../src/seed.js';
import { CATALOG } from '../src/catalog.js';
const PORT = 8791, B = `http://localhost:${PORT}`, PW = 'test-password-123';
let proc, dir, admin = '', rider = '';
const call = async (path, data, { cookie = '', headers = {}, raw } = {}) => {
  const r = await fetch(B + '/api/' + path, data === undefined ? { headers: { cookie, ...headers } } : { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...headers }, body: raw ? data : JSON.stringify(data) });
  return { s: r.status, b: await r.json().catch(() => null), c: (r.headers.get('set-cookie') || '').split(';')[0], full: r.headers.get('set-cookie') };
};
const A = (p, d) => call('admin/' + p, d, { cookie: admin }), R = (p, d) => call('rider/' + p, d, { cookie: rider });
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kl-'));
  proc = spawn('node_modules/.bin/wrangler', ['dev', '--port', PORT, '--persist-to', dir, '--var', `ADMIN_PASSWORD:${PW}`], { stdio: 'ignore', detached: true, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(B + '/api/shop')).ok) return; } catch { /* চালু হচ্ছে */ } await new Promise(r => setTimeout(r, 500)); }
  throw new Error('সার্ভার চালু হয়নি');
});
after(() => { try { process.kill(-proc.pid); } catch { /* আগেই বন্ধ */ } rmSync(dir, { recursive: true, force: true }); });

const order = (over = {}) => ({ name: 'রহিমা', phone: '01712345678', address: 'মাস্টার বাড়ি', zone: 3, pay: 'cod', items: [{ id: 14, qty: 5 }], extra: [], total: 290, ...over });
let slot, placed;

test('লগইন ছাড়া অ্যাডমিন ও ডেলিভারির তথ্য বন্ধ', async () => {
  for (const p of ['admin/data', 'admin/orders?date=2026-01-01', 'admin/report?from=2026-01-01&to=2026-01-02', 'rider/orders']) assert.equal((await call(p)).s, 401, p);
  assert.equal((await call('admin/settings', { open: true })).s, 401);
  assert.equal((await call('admin/orders/1', { status: 'delivered' }, { cookie: 'kl_admin=x' })).s, 401);
});
test('নতুন দোকান বন্ধ থাকে, নমুনা দামে খোলা যায় না', async () => {
  const shop = (await call('shop')).b;
  assert.equal(shop.rules.open, false); assert.equal(shop.products.length, PRODUCTS.length + CATALOG.length); assert.ok(!('cost' in shop.products[0]));
  slot = shop.slots.find(s => s.slot !== 'urgent').id;
  assert.equal((await call('orders', order({ slot }))).s, 409);
  const l = await call('admin/login', { password: PW });
  assert.equal(l.s, 200); assert.match(l.full, /HttpOnly/); assert.match(l.full, /SameSite=Strict/); admin = l.c;
  assert.equal((await A('settings', { open: true })).s, 400);
  assert.equal((await A('check-prices', {})).s, 200);
  assert.equal((await A('settings', { open: true })).s, 200);
});
test('অর্ডারের দাম সার্ভার ঠিক করে', async () => {
  assert.equal((await call('orders', order({ slot, total: 1 }))).s, 409);
  assert.equal((await call('orders', order({ slot, items: [{ id: 14, qty: 1.5 }] }))).s, 400);
  assert.equal((await call('orders', order({ slot, items: [{ id: 14, qty: -5 }] }))).s, 400);
  assert.equal((await call('orders', order({ slot, items: [{ id: 14, qty: 1 }], total: 98 }))).s, 400);
  assert.equal((await call('orders', order({ slot, zone: 13 }))).s, 400);
  assert.equal((await call('orders', order({ slot: '2020-01-01_am' }))).s, 409);
  assert.equal((await call('orders', order({ slot, pay: 'bkash', trx: 'ABCD123456' }))).s, 400);
  assert.equal((await call('orders', order({ slot }), { headers: { origin: 'https://evil.example' } })).s, 403);
  const r = await call('orders', order({ slot, extra: ['গায়ে মাখার তেল <img src=x>'] }));
  assert.equal(r.s, 200, JSON.stringify(r.b)); placed = r.b; assert.equal(placed.token.length, 32);
});
test('ট্র্যাকিং শুধু গোপন লিংকে, ঠিকানা ও ফোন দেখায় না', async () => {
  const t = await call('orders/' + placed.token);
  assert.equal(t.s, 200); assert.equal(t.b.total, 290); assert.match(t.b.code, /^\d{4}$/);
  assert.ok(!('phone' in t.b) && !('address' in t.b)); placed.code = t.b.code;
  assert.equal((await call('orders/' + placed.id)).s, 404); assert.equal((await call('orders/' + 'a'.repeat(32))).s, 404);
});
test('দাম বসানো, লোক দেওয়া, কোড দিয়ে ডেলিভারি, হিসাব', async () => {
  const date = slot.slice(0, 10), get = async () => (await A('orders?date=' + date)).b.orders.find(o => o.id === placed.id);
  let o = await get(); assert.equal(o.items.length, 2); assert.equal(o.past, 0);
  const u = `orders/${placed.id}`;
  assert.equal((await A(u, { status: 'delivered' })).s, 409);
  assert.equal((await A(u, { status: 'confirmed' })).s, 200);
  assert.equal((await A(u, { status: 'out' })).s, 409, 'দাম ছাড়া বেরোনো যাবে না');
  const m = await A('riders', { name: 'করিম', phone: '01812345678', active: true, newCode: true });
  const other = await A('riders', { name: 'সোহেল', phone: '01912345678', active: true, newCode: true });
  assert.equal(m.b.code.length, 10);
  assert.equal((await call('rider/login', { code: 'WRONGCODE1' })).s, 401);
  rider = (await call('rider/login', { code: m.b.code })).c;
  assert.equal((await R('orders')).b.orders.length, 0);
  assert.equal((await A(u, { rider_id: m.b.id })).s, 200);
  assert.equal((await R(u + '/out', {})).s, 409);
  assert.equal((await A(u, { items: o.items.map(i => ({ id: i.id, qty: i.qty, price: i.price ?? 120, cost: i.cost ?? 100 })) })).s, 200);
  assert.equal((await get()).total, 410);
  assert.equal((await R('orders')).b.orders[0].total, 410); assert.ok(!('code' in (await R('orders')).b.orders[0]));
  const oc = (await call('rider/login', { code: other.b.code })).c;
  assert.equal((await call(`rider/${u}/deliver`, { code: placed.code }, { cookie: oc })).s, 409, 'অন্যের অর্ডার');
  assert.equal((await call('admin/data', undefined, { cookie: oc })).s, 401);
  assert.equal((await R(u + '/deliver', { code: placed.code })).s, 409, 'রওনা না দিয়ে শেষ করা যাবে না');
  const spot = { lat: 24.8, lng: 90.4, acc: 10 };
  assert.equal((await R('location', spot)).s, 409, 'রাস্তায় না থাকলে জায়গা জমা হয় না');
  assert.equal((await R(u + '/out', {})).s, 200);
  assert.equal((await call('rider/location', spot)).s, 401);
  assert.equal((await call('orders/' + placed.token)).b.spot, null);
  assert.equal((await R('location', spot)).s, 200);
  await call(`orders/${placed.token}/location`, { lat: 24.75, lng: 90.4, acc: 9 });
  const seen = (await call('orders/' + placed.token)).b; assert.equal(seen.spot.lat, 24.8); assert.equal(seen.spot.km, 5.6); assert.ok(!('loc' in seen));
  assert.equal((await R('location', { stop: true })).s, 200); assert.equal((await call('orders/' + placed.token)).b.spot, null);
  await R('location', spot);
  assert.equal((await call('orders/' + placed.token)).b.rider.name, 'করিম');
  assert.equal((await call(`orders/${placed.token}/cancel`, {})).s, 409);
  const wrong = placed.code === '0000' ? '1111' : '0000';
  assert.equal((await R(u + '/deliver', { code: wrong })).s, 400);
  assert.equal((await R(u + '/deliver', { code: placed.code })).s, 200);
  assert.equal((await R('orders')).b.orders.length, 0);
  assert.equal((await call('orders/' + placed.token)).b.rider, null);
  const today = (await A('data')).b.today, d = (await A(`report?from=${today}&to=${today}`)).b.days[0];
  assert.deepEqual([d.orders, d.total, d.goods, d.cost, d.delivery], [1, 410, 360, 320, 50]);
  await A('riders/' + m.b.id, { name: 'করিম', phone: '01812345678', active: false });
  assert.equal((await R('orders')).s, 401, 'বন্ধ করলে সাথে সাথে ঢোকা বন্ধ');
});
test('৫ বার ভুল কোডে তালা, কাস্টমার নতুন অর্ডার বাতিল করতে পারে', async () => {
  const r = (await call('orders', order({ slot }))).b, m = (await A('riders', { name: 'ক', phone: '01812345679', active: true, newCode: true })).b;
  const ck = (await call('rider/login', { code: m.code })).c, code = (await call('orders/' + r.token)).b.code, wrong = code === '0000' ? '1111' : '0000';
  await A('orders/' + r.id, { rider_id: m.id, status: 'confirmed' }); await call(`rider/orders/${r.id}/out`, {}, { cookie: ck });
  for (let i = 0; i < 5; i++) assert.equal((await call(`rider/orders/${r.id}/deliver`, { code: wrong }, { cookie: ck })).s, 400);
  assert.equal((await call(`rider/orders/${r.id}/deliver`, { code }, { cookie: ck })).s, 409);
  const x = (await call('orders', order({ slot }))).b;
  assert.equal((await call(`orders/${x.token}/cancel`, {})).s, 200); assert.equal((await call('orders/' + x.token)).b.status, 'cancelled');
});
test('বিদেশ থেকে bKash অর্ডার, একই TrxID ধরা পড়ে', async () => {
  await A('settings', { bkash: '01712345670' });
  const o = order({ slot, phone: '01712345679', pay: 'bkash', trx: 'abcd১২৩৪৫৬', payer: { name: 'হাসান', phone: '+966 501234567' } });
  assert.equal((await call('orders', o)).s, 200); assert.equal((await call('orders', o)).s, 200);
  const l = (await A('orders?date=' + slot.slice(0, 10))).b.orders.filter(x => x.trx);
  assert.deepEqual([l.length, l[0].trx, l[0].trx_dup, l[0].payer_phone], [2, 'ABCD123456', 1, '+966501234567']);
  // আগে টাকা দেওয়ার পর জিনিস যোগ হলে বাকিটা দেখা যায়
  const x = l[0], m = (await A('riders', { name: 'খ', phone: '01812345670', active: true, newCode: true })).b;
  assert.equal((await A('orders/' + x.id, { paid: 290 })).s, 200);
  await A('orders/' + x.id, { rider_id: m.id, status: 'confirmed', items: x.items.map(i => ({ id: i.id, qty: 10, price: 48, cost: 44 })) });
  const ck = (await call('rider/login', { code: m.code })).c, ro = (await call('rider/orders', undefined, { cookie: ck })).b.orders[0];
  assert.deepEqual([ro.total, ro.due], [530, 240]);
  assert.equal((await A('orders/' + x.id, { paid: -5 })).s, 400);
});
test('লোকেশন: শুধু অ্যাডমিন ও নিজের ডেলিভারির লোক দেখে, শেষ হলে মুছে যায়', async () => {
  const here = { lat: 24.75, lng: 90.4, acc: 12 }, mk = over => call('orders', order({ slot, phone: '01812345699', ...over }));
  assert.equal((await mk({ loc: { lat: 24.7, lng: 46.7, acc: 9 } })).s, 400); // সৌদি থেকে
  const o = (await mk({ loc: here })).b, far = (await mk({ loc: here, payer: { name: 'করিম', phone: '+966501234567' } })).b;
  const track = async t => (await call('orders/' + t)).b, row = async id => (await A('orders?date=' + slot.slice(0, 10))).b.orders.find(x => x.id === id);
  const t = await track(o.token); assert.ok(t.loc_at); assert.ok(!('lat' in t) && !JSON.stringify(t).includes('24.75'));
  assert.equal((await track(far.token)).loc_at, null);
  assert.equal((await row(o.id)).lat, 24.75);
  const sees = async k => { const x = (await call('orders/' + k)).b; return [x.from, !!x.loc_at]; };
  assert.deepEqual(await sees(far.token), ['করিম', false]); assert.equal((await sees(o.token))[0], null); // বাড়ির লোকেশন না আসা পর্যন্ত চাওয়া হয়
  assert.equal((await call(`orders/${far.token}/location`, { ...here, lat: 24.8 })).s, 200); assert.deepEqual(await sees(far.token), ['করিম', true]); assert.equal((await row(far.id)).lat, 24.8);
  assert.equal((await call(`orders/${far.token}/location`, { lat: 'x', lng: 1, acc: 1 })).s, 400);
  assert.equal((await call(`orders/${far.token}/location`, { stop: true })).s, 200); assert.equal((await row(far.id)).lat, null);
  assert.equal((await call(`orders/${o.token}/cancel`, {})).s, 200); assert.equal((await row(o.id)).lat, null);
  assert.equal((await call(`orders/${o.token}/location`, here)).s, 409);
  assert.equal((await call(`orders/${far.token}/location`, here)).s, 200);
  await A('orders/' + far.id, { status: 'cancelled' }); assert.equal((await row(far.id)).lat, null);
});
test('প্যাকেজ আর নতুন আইটেম অ্যাডমিন যোগ করে', async () => {
  const shop = (await call('shop')).b; assert.equal(shop.packages.length, 3);
  for (const k of shop.packages) for (const [id, q] of k.items) { const p = shop.products.find(x => x.id === id); assert.ok(p && Number.isInteger(Math.round(q / p.step * 1e6) / 1e6), k.name); }
  const p = (await A('products', { name: 'ধনে পাতা', cat: 'সবজি', unit: 'আঁটি', emoji: '', step: 1, price: 15, cost: 10, weight: 0.1, active: true })).b;
  const pack = over => ({ name: 'ছোট বাজার', note: '', items: [[p.id, 2], [1, 1]], active: true, ...over });
  assert.equal((await call('admin/packages', pack())).s, 401);
  for (const items of [[], [[1, 1]], [[1, 1], [1, 1]], [[1, 0.3], [2, 1]], [[999, 1], [1, 1]], [[1, -1], [2, 1]], 'x']) assert.equal((await A('packages', pack({ items }))).s, 400, JSON.stringify(items));
  assert.equal((await A('packages', pack())).s, 200);
  const now = (await call('shop')).b, k = now.packages.at(-1); assert.ok(now.products.some(x => x.id === p.id)); assert.deepEqual(k.items, [[p.id, 2], [1, 1]]);
  await A('packages/' + k.id, pack({ active: false })); assert.equal((await call('shop')).b.packages.length, 3); assert.equal((await A('data')).b.packages.length, 4);
});
test('রিভিউ: জিনিস পৌঁছানোর পর, প্রতি অর্ডারে একটা', async () => {
  const open = (await call('orders', order({ slot, phone: '01812345688' }))).b, rv = (t, d) => call(`orders/${t}/review`, d);
  assert.equal((await rv(open.token, { stars: 5 })).s, 409);
  assert.equal((await rv('a'.repeat(32), { stars: 5 })).s, 404);
  for (const stars of [0, 6, 4.5, '5', null]) assert.equal((await rv(placed.token, { stars })).s, 400);
  assert.equal((await rv(placed.token, { stars: 5, text: 'x'.repeat(501) })).s, 400);
  assert.equal((await rv(placed.token, { stars: 2, text: 'দেরি' })).s, 200);
  assert.equal((await rv(placed.token, { stars: 4, text: '<b>তাজা</b>' })).s, 200);
  const pub = (await call('reviews')).b; assert.deepEqual([pub.n, pub.avg, pub.list.length], [1, 4, 1]);
  assert.deepEqual(Object.keys(pub.list[0]).sort(), ['at', 'name', 'reply', 'stars', 'text', 'village']);
  assert.equal((await call('admin/reviews')).s, 401); assert.equal((await call('admin/reviews/' + placed.id, { hidden: true })).s, 401);
  await A('reviews/' + placed.id, { reply: 'ধন্যবাদ' }); assert.equal((await call('orders/' + placed.token)).b.review.reply, 'ধন্যবাদ');
  await A('reviews/' + placed.id, { hidden: true });
  const hid = (await call('shop')).b.reviews; assert.deepEqual([hid.n, hid.avg, hid.list.length], [1, 4, 0]);
  assert.equal((await A('reviews')).b.list[0].hidden, 1);
  await call(`orders/${open.token}/cancel`, {});
});
test('কয়েকটা ডেলিভারির পর একবার ডেলিভারি ফ্রি', async () => {
  await A('settings', { loyalEvery: 2 });
  const phone = '01912345670', mk = over => call('orders', order({ slot, phone, ...over })), full = 290, less = 240;
  const loyal = async (tokens, p = phone) => (await call('loyalty', { phone: p, tokens })).b.loyal;
  const a = (await mk()).b, b = (await mk()).b;
  assert.equal(await loyal([a.token]), null, 'পৌঁছানোর আগে কিছু না');
  await A('orders/' + a.id, { status: 'confirmed' }); await A('orders/' + a.id, { status: 'delivered' });
  assert.deepEqual([(await loyal([a.token])).step, (await loyal([a.token])).free], [1, 0]);
  assert.equal((await mk({ gift: a.token, total: less })).s, 409, 'পাওনা নেই');
  await A('orders/' + b.id, { status: 'confirmed' }); await A('orders/' + b.id, { status: 'delivered' });
  assert.equal((await loyal([a.token])).free, 1);
  assert.equal(await loyal([]), null); assert.equal(await loyal([a.token], '01912345671'), null, 'অন্য নম্বরে দেখা যায় না');
  assert.equal((await mk({ phone: '01912345671', gift: a.token, total: less })).s, 409, 'অন্য নম্বরে চলে না');
  const two = await Promise.all([mk({ gift: a.token, total: less }), mk({ gift: a.token, total: less })]);
  assert.deepEqual(two.map(x => x.s).sort(), [200, 409], 'এক উপহার একবারই');
  const g = two.find(x => x.s === 200).b, row = async () => (await A('orders?date=' + slot.slice(0, 10))).b.orders.find(x => x.id === g.id);
  assert.deepEqual([(await row()).gift, (await row()).total, (await loyal([a.token])).free], [1, less, 0]);
  await A('orders/' + g.id, { items: [] }); assert.equal((await row()).total, less, 'ফর্দ বদলালেও উপহার থাকে');
  await A('orders/' + g.id, { gift: false }); assert.deepEqual([(await row()).total, (await loyal([a.token])).free], [full, 1]);
  await A('orders/' + g.id, { gift: true }); assert.equal((await row()).total, less);
  await call(`orders/${g.token}/cancel`, {}); assert.equal((await loyal([a.token])).free, 1, 'বাতিল হলে উপহার ফেরত');
  await A('settings', { loyalEvery: 10 });
});
test('ছবি: শুধু JPEG', async () => {
  const up = (data, type) => fetch(B + '/api/admin/photo/product/1', { method: 'POST', headers: { cookie: admin, 'content-type': type }, body: data });
  assert.equal((await up('<svg/>', 'image/jpeg')).status, 400);
  assert.equal((await up(new Uint8Array([0xff, 0xd8, 0xff, 1, 2]), 'image/jpeg')).status, 200);
  const g = await fetch(B + '/img/p/1'); assert.equal(g.headers.get('content-type'), 'image/jpeg'); assert.equal((await g.arrayBuffer()).byteLength, 5);
});
test('রকম: দল, এক পাতার দাম একসাথে, নতুন রকমে দলের ছবি', async () => {
  const oil = () => call('shop').then(r => r.b.products.filter(p => p.grp === 'সয়াবিন তেল'));
  const list = await oil(); assert.ok(list.length > 10); assert.equal(list[0].id, 22); assert.equal(list[0].img, 'mix-oil');
  const [a, b] = list.slice(1);
  assert.equal((await A('prices', { items: [[a.id, 199, 180, true], [b.id, 210, 200, false]] })).s, 200);
  const now = await oil(); assert.equal(now.find(p => p.id === a.id).price, 199); assert.ok(!now.some(p => p.id === b.id));
  for (const items of [[], [[a.id, 0, 5, true]], [[a.id, 1.5, 5, true]], [null], 'x']) assert.equal((await A('prices', { items })).s, 400);
  assert.equal((await call('admin/prices', { items: [[a.id, 1, 1, true]] })).s, 401);
  const id = (await A('products', { name: 'সয়াবিন তেল, নতুন ১ লিটার', grp: 'সয়াবিন তেল', cat: 'তেল-মসলা', unit: 'বোতল', emoji: '', step: 1, price: 205, cost: 190, weight: 1, active: true })).b.id;
  assert.equal((await oil()).find(p => p.id === id).img, '22');
});
test('পাতা, হেডার ও ক্যাশ', async () => {
  for (const p of ['/', '/admin', '/rider', '/app.js', '/logic.js', '/style.css', '/icon-192.png', '/manifest.webmanifest', '/fonts/bn.woff2']) {
    const r = await fetch(B + p); assert.equal(r.status, 200, p); assert.match(r.headers.get('content-security-policy'), /script-src 'self'/); await r.arrayBuffer();
    assert.equal((await fetch(B + p, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304, p);
  }
  assert.match((await fetch(B + '/fonts/bn.woff2')).headers.get('cache-control'), /immutable/);
  for (const p of ['/_headers', '/src/index.js', '/constructor', '/.dev.vars']) assert.equal((await fetch(B + p)).status, 404, p);
});
test('পাসওয়ার্ড বারবার ভুল দিলে তালা', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('admin/login', { password: 'x' })).s, 401);
  assert.equal((await call('admin/login', { password: PW })).s, 429);
});
