import test from 'node:test';
import assert from 'node:assert/strict';
import { quote, openSlots, validQty, normPhone, normAnyPhone } from '../public/logic.js';
import { RULES, ZONES } from '../src/seed.js';
const far = { charge: 50, urgent: 60 }, L = (price, qty, weight = 1) => ({ price, qty, weight });

test('সাধারণ অর্ডারে এলাকার চার্জ যোগ হয়', () => {
  const q = quote([L(30, 2.5), L(190, 1)], far, false, RULES);
  assert.deepEqual([q.subtotal, q.delivery, q.heavy, q.total, q.belowMin], [265, 50, 0, 315, false]);
});
test('১০০০ টাকায় ডেলিভারি ফ্রি, ৯৯৯ এ না', () => {
  assert.equal(quote([L(1000, 1)], far, false, RULES).total, 1000);
  assert.equal(quote([L(999, 1)], far, false, RULES).total, 1049);
});
test('জরুরি হলে ফ্রি হয় না', () => assert.equal(quote([L(1000, 1)], far, true, RULES).total, 1060));
test('২০ কেজির বেশি হলে ভারী চার্জ, ঠিক ২০ তে না', () => {
  assert.equal(quote([L(58, 20)], far, false, RULES).heavy, 0);
  assert.equal(quote([L(58, 21)], far, false, RULES).heavy, 20);
});
test('সর্বনিম্ন অর্ডার, তবে দাম ছাড়া জিনিস থাকলে আটকায় না', () => {
  assert.equal(quote([L(199, 1)], far, false, RULES).belowMin, true);
  assert.equal(quote([L(200, 1)], far, false, RULES).belowMin, false);
  assert.equal(quote([L(null, 1)], far, false, RULES).belowMin, false);
});
test('পরিমাণ ধাপ মেনে চলে', () => {
  assert.ok(validQty(0.75, 0.25) && validQty(200, 1));
  for (const q of [0, -1, 0.3, 201, NaN, Infinity, '1', null]) assert.ok(!validQty(q, 0.5), String(q));
});
test('ফোন নম্বর', () => {
  for (const p of ['01712345678', '০১৭১২৩৪৫৬৭৮', '+8801712345678', '8801712345678', '01712-345678']) assert.equal(normPhone(p), '01712345678', p);
  for (const p of ['0171234567', '01212345678', '', null, 'abc']) assert.equal(normPhone(p), null);
  assert.equal(normAnyPhone('+966 50 123 4567'), '+966501234567');
});
test('রাউন্ডের সময় বাংলাদেশের ঘড়িতে', () => {
  const at = s => openSlots(Date.parse(s + '+06:00'), RULES).map(x => x.id);
  assert.deepEqual(at('2026-12-30T07:59:00'), ['2026-12-30_am', '2026-12-30_pm', '2026-12-31_am', '2026-12-31_pm']);
  assert.deepEqual(at('2026-12-30T08:00:00'), ['2026-12-30_urgent', '2026-12-30_pm', '2026-12-31_am', '2026-12-31_pm']);
  assert.deepEqual(at('2026-12-31T23:30:00'), ['2027-01-01_am', '2027-01-01_pm']);
  assert.equal(at('2026-12-30T00:10:00')[0], '2026-12-30_am');
});
test('ঠিক করা চার্জগুলো', () => {
  const c = (v, p) => ZONES.find(z => z.village === v && z.para.includes(p));
  assert.equal(c('ছনধরা', 'শেষ মাথা').charge, 50);
  assert.equal(c('লাউয়ারি', 'গাবতলী').charge, 40);
  assert.equal(c('বাইনজান', 'উত্তর').active, 0);
  assert.ok(ZONES.every(z => z.urgent >= z.charge && z.urgent >= 50));
});

test('উপহারে ডেলিভারি ফ্রি, তবে জরুরি বা এমনিতেই ফ্রি হলে খরচ হয় না', () => {
  const q = (...k) => quote(...k, RULES, true);
  assert.deepEqual([q([L(300, 1)], far, false).total, q([L(300, 1)], far, false).gifted], [300, true]);
  assert.deepEqual([q([L(300, 1)], far, true).total, q([L(300, 1)], far, true).gifted], [360, false]);
  assert.equal(q([L(1000, 1)], far, false).gifted, false);
});

test('লোকেশন থেকে পাড়া আর চেনা জায়গা', async () => {
  const { zoneAt, landmark } = await import('../public/places.js'), { ZONES } = await import('../src/seed.js');
  const at = (lat, lng, acc = 20) => { const z = ZONES.find(z => z.id === zoneAt({ lat, lng, acc })); return z ? `${z.village} ${z.charge}` : null; };
  assert.equal(at(24.9951, 90.2527), 'ছনধরা 20');
  assert.equal(at(24.9895, 90.2418), 'চিকনা 20');
  assert.equal(at(24.9855, 90.2333), 'চিকনা 40');
  assert.equal(at(24.9850, 90.2735), 'লাউয়ারি 40');
  assert.equal(at(25.0071, 90.2470), 'কুমার পাড়া 30');
  assert.equal(at(24.9895, 90.2418, 200), 'চিকনা 20');
  assert.equal(at(24.9895, 90.2418, 2000), null, 'খুব ঢিলা');
  assert.equal(at(24.9535, 90.3622), null, 'ফুলপুর শহর');
  assert.equal(at(24.9747, 90.2388), null, 'হাটপাগলা এলাকার বাইরে');
  assert.equal(landmark({ lat: 24.9882, lng: 90.2413458 }, String), 'চিকনা পূর্ব পাড়া জামে মসজিদ থেকে 110 মিটার দক্ষিণে');
  assert.equal(landmark({ lat: 24.7512, lng: 90.4123 }, String), null);
});

test('তালিকার সব ছবি ফাইলে আছে, আর এক কোম্পানির ছবি অন্য কোম্পানিতে বসে না', async () => {
  const { existsSync } = await import('node:fs'), { CATALOG, IMAGES } = await import('../src/catalog.js');
  for (const [id, img] of IMAGES) assert.ok(!img || existsSync(new URL(`../public/photos/${img}.webp`, import.meta.url)), `${id} ${img}`);
  const has = (name, img) => assert.equal(CATALOG.find(p => p.name === name)?.img, img, name);
  has('সয়াবিন তেল, রূপচাঁদা ৫ লিটার', 'pk-oil-rup5'); has('সয়াবিন তেল, তীর ২ লিটার', 'pk-oil-teer1'); has('হলুদ গুঁড়া, প্রাণ ২০০ গ্রাম', 'pk-hol-pran'); has('সয়াবিন তেল, ফ্রেশ ১ লিটার', 'pk-oil-fresh1'); has('চা পাতা, সিলন ২০০ গ্রাম', '27'); has('ডাল', undefined);
});
