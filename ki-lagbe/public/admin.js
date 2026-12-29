import { h, $, bn, taka, qtyText, dateText, SLOT, PAY, STATUS, api, toast, act, field, pic as photo, mapRow, stars, ago } from './common.js';
import { askHome } from './home.js';
import { pinMap } from './map.js';
import { zoneAt } from './places.js';
import { toEnDigits } from './logic.js';

let D, tab = 'orders', date, slotF = '', O;
const show = (...k) => $('#main').replaceChildren(...k.flat(9).filter(Boolean));
const n = v => { const x = Number(toEnDigits(v)); return String(v).trim() === '' || !Number.isFinite(x) ? NaN : x; };
const inp = (value, props = {}) => h('input', { value: value ?? '', ...props });
const numInp = (v, props) => inp(v, { inputmode: 'decimal', required: true, ...props });
const pic = p => h('span', { class: 'pic' }, photo(p));

addEventListener('logged-out', login);
function login() {
  const p = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  show(h('form', { class: 'login', onsubmit: act(async () => { await api('admin/login', { password: p.value }); await start(); }) },
    h('h1', {}, 'অ্যাডমিন লগইন'), field('পাসওয়ার্ড', p), h('button', { class: 'btn big', type: 'submit' }, 'লগইন করুন')));
}
async function start() {
  D = await api('admin/data'); date ||= D.today;
  await draw();
}
const TABS = { orders: 'অর্ডার', bazar: 'আজকের বাজার', products: 'পণ্য', packs: 'প্যাকেজ', zones: 'এলাকা', riders: 'ডেলিভারির লোক', reviews: 'রিভিউ', report: 'হিসাব', settings: 'সেটিংস' };
async function draw() {
  const nav = h('div', { class: 'tabs' }, Object.entries(TABS).map(([k, v]) => h('button', { 'aria-pressed': String(k === tab), onclick: act(async () => { tab = k; await draw(); }) }, v)));
  const on = D.rules.open, left = D.products.filter(p => p.active && !p.checked).length, ready = D.products.some(p => p.active && p.checked);
  const flip = act(async () => {
    if (!on && !ready) { tab = 'products'; await draw(); throw new Error('আগে দাম মিলিয়ে নিন, তারপর দোকান চালু হবে'); }
    if (!confirm(on ? 'দোকান বন্ধ করবেন? নতুন অর্ডার আসবে না।' : left ? `${bn(left)}টা পণ্যের দাম মেলানো হয়নি, সেগুলো কাস্টমার দেখবে না। দোকান চালু করবেন?` : 'দোকান চালু করবেন? কাস্টমার অর্ডার দিতে পারবে।')) return;
    await api('admin/settings', { open: !on }); await refresh(on ? 'দোকান বন্ধ হয়েছে' : 'দোকান চালু হয়েছে');
  });
  show(h('div', { class: 'shopsw' + (on ? ' on' : '') }, h('span', {}, h('b', {}, on ? 'দোকান চালু আছে' : 'দোকান বন্ধ আছে'), h('small', {}, on ? 'কাস্টমার অর্ডার দিতে পারছে' : ready ? 'চালু করলে অর্ডার আসবে' : 'আগে পণ্যের দাম মিলিয়ে নিন')),
    h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': 'দোকান চালু', onclick: flip }, h('i'))), nav, await VIEWS[tab]());
}
const refresh = async msg => { D = await api('admin/data'); await draw(); if (msg) toast(msg); };

function dateBar() {
  return h('div', { class: 'bar2' },
    h('input', { type: 'date', value: date, 'aria-label': 'তারিখ', onchange: e => { if (e.target.value) { date = e.target.value; draw().catch(x => toast(x.message, true)); } } }),
    h('select', { 'aria-label': 'রাউন্ড', onchange: e => { slotF = e.target.value; draw(); } }, h('option', { value: '' }, 'সব রাউন্ড'), Object.entries(SLOT).map(([k, v]) => h('option', { value: k, selected: k === slotF }, v))),
    h('button', { class: 'btn plain', onclick: act(() => draw()) }, 'রিফ্রেশ'));
}
const load = async () => { O = await api('admin/orders?date=' + date); return O.orders.filter(o => !slotF || o.slot === slotF); };

async function orders() {
  const list = await load(), out = [dateBar()];
  if (O.upcomingNew) out.push(h('p', { class: 'notice' }, `পরের দিনের ${bn(O.upcomingNew)}টা নতুন অর্ডার আছে, তারিখ বদলে দেখুন।`));
  if (!list.length) out.push(h('p', { class: 'empty' }, 'এই দিনে কোনো অর্ডার নেই।'));
  const rank = { new: 0, confirmed: 1, out: 1, delivered: 2, cancelled: 3 };
  const heads = [`নতুন, ফোন করে নিশ্চিত করুন`, 'ডেলিভারি লিস্ট, গ্রাম অনুযায়ী', 'পৌঁছেছে', 'বাতিল'];
  for (const r of [0, 1, 2, 3]) {
    const g = list.filter(o => rank[o.status] === r);
    if (g.length) out.push(h('h2', { class: 'group' }, `${heads[r]} (${bn(g.length)})`), g.map(orderCard));
  }
  return out;
}
function orderCard(o) {
  const live = !['delivered', 'cancelled'].includes(o.status);
  const every = D.rules.loyalEvery, due = every ? Math.floor(o.past / every) - o.gifts_used : 0;
  const wait = o.items.some(i => i.price == null && i.qty > 0);
  // লোকেশন যে পাড়ায় পড়ে তার চার্জ বেশি হলে জানাই
  const at = live && o.lat != null && D.zones.find(z => z.id === zoneAt(o)), more = at && at.charge > o.zone_charge;
  const status = (s, label, cls = '') => h('button', { class: 'btn ' + cls, onclick: act(async () => {
    if (['cancelled', 'delivered'].includes(s) && !confirm(`অর্ডার ${bn(o.id)}: ${label}?`)) return;
    await api('admin/orders/' + o.id, { status: s }); await draw(); toast('সেভ হয়েছে');
  }) }, label);
  return h('article', { class: 'order' },
    h('header', {}, h('div', {}, h('b', {}, `#${bn(o.id)} ${o.name}`), h('p', {}, o.area)), h('b', {}, taka(o.total))),
    h('p', {}, h('span', { class: 'tag' + (o.slot === 'urgent' ? ' bad' : '') }, SLOT[o.slot]), h('span', { class: 'tag' }, STATUS[o.status]),
      o.gift > 0 && h('span', { class: 'tag' }, 'উপহারের ফ্রি ডেলিভারি'), due > 0 && live && !o.gift && h('span', { class: 'tag warn' }, `${bn(due)}টা ফ্রি ডেলিভারি পাওনা`),
      !o.past && live && h('span', { class: 'tag warn' }, 'নতুন কাস্টমার'), wait && h('span', { class: 'tag warn' }, 'দাম বসান'),
      o.slot_date < D.today && live && h('span', { class: 'tag bad' }, `আগের দিনের: ${dateText(o.slot_date)}`),
      o.code_fails >= 5 && live && h('span', { class: 'tag bad' }, 'কোড ৫ বার ভুল')),
    h('p', {}, h('a', { href: 'tel:' + o.phone }, o.phone), ' ', h('a', { href: 'https://wa.me/88' + o.phone, rel: 'noopener' }, 'WhatsApp')),
    more && h('p', { class: 'notice' }, `লোকেশন পড়েছে ${at.village}, ${at.para} এ, যেখানে চার্জ ${taka(at.charge)}। অর্ডারে ধরা আছে ${taka(o.zone_charge)}, ফোনে মিলিয়ে নিন।`),
    h('p', {}, o.address), mapRow(o, pinMap), o.note && h('p', {}, 'কথা: ' + o.note),
    o.payer_name && h('p', {}, `বিদেশ বা দূর থেকে দিয়েছেন: ${o.payer_name}, ${o.payer_phone}`),
    o.payer_name && live && o.lat == null && h('p', { class: 'notice' }, 'বাড়ির লোকেশন এখনো আসেনি। ', h('a', { href: askHome(o.payer_name, `${location.origin}/#t=${o.token}`, o.phone).wa, target: '_blank', rel: 'noopener' }, 'WhatsApp এ বাড়িতে চেয়ে পাঠান')),
    h('p', {}, PAY[o.pay_method], o.trx && ` TrxID ${o.trx} `, o.trx && h('span', { class: 'tag' + (o.paid ? '' : ' warn') }, o.paid ? `পেয়েছি ${taka(o.paid)}` : `মেলানো বাকি, ${taka(o.asked)} আসার কথা`), o.paid > 0 && live && o.paid !== o.total && h('span', { class: 'tag warn' }, o.paid < o.total ? `আরও নিতে হবে ${taka(o.total - o.paid)}` : `ফেরত দিতে হবে ${taka(o.paid - o.total)}`), o.trx_dup > 0 && h('span', { class: 'tag bad' }, 'একই TrxID আগেও এসেছে')),
    h('details', { open: wait && live }, h('summary', {}, `${bn(o.items.length)} পদ`), itemsForm(o, live)),
    live && h('div', { class: 'acts' },
      h('select', { 'aria-label': 'ডেলিভারির লোক', onchange: e => { const v = e.target.value; api('admin/orders/' + o.id, { rider_id: v ? Number(v) : null }).then(() => toast('সেভ হয়েছে'), x => toast(x.message, true)); } },
        h('option', { value: '' }, 'ডেলিভারির লোক বাছুন'), D.riders.filter(r => r.active || r.id === o.rider_id).map(r => h('option', { value: r.id, selected: r.id === o.rider_id }, r.name))),
      o.status === 'new' && status('confirmed', 'নিশ্চিত করুন'),
      o.status === 'confirmed' && status('out', 'রাস্তায় বেরিয়েছে'),
      ['confirmed', 'out'].includes(o.status) && status('delivered', 'পৌঁছে গেছে', 'plain'),
      o.trx && h('button', { class: 'btn plain', onclick: act(async () => { const v = prompt(`${PAY[o.pay_method]} এ আসলে কত টাকা এসেছে?`, o.paid || o.asked); if (v === null) return; await api('admin/orders/' + o.id, { paid: n(v) }); await draw(); toast('টাকা সেভ হয়েছে'); }) }, o.paid ? 'টাকা বদলান' : 'টাকা মিলেছে'),
      (o.gift > 0 || o.delivery > 0) && o.slot !== 'urgent' && h('button', { class: 'btn plain', onclick: act(async () => { await api('admin/orders/' + o.id, { gift: !o.gift }); await draw(); toast('সেভ হয়েছে'); }) }, o.gift ? 'ডেলিভারি চার্জ আবার বসান' : 'ডেলিভারি ফ্রি করে দিন'),
      status('cancelled', 'বাতিল', 'red')),
    o.status === 'cancelled' && h('div', { class: 'acts' }, status('new', 'আবার চালু করুন', 'plain')));
}
function itemsForm(o, live) {
  if (!live) return h('table', {}, o.items.map(i => h('tr', {}, h('td', {}, i.name), h('td', {}, qtyText(i.qty, i.unit)), h('td', {}, i.price == null ? '' : taka(Math.round(i.price * i.qty))))));
  const list = o.items.map(i => ({ id: i.id, q: numInp(i.qty, { 'aria-label': i.name + ' পরিমাণ' }), p: numInp(i.price, { required: false, 'aria-label': i.name + ' দাম' }), c: numInp(i.cost, { required: false, 'aria-label': i.name + ' কেনা দাম' }), i }));
  return h('form', { class: 'edit', onsubmit: act(async () => {
    const opt = x => x.value.trim() === '' ? null : n(x.value);
    await api('admin/orders/' + o.id, { items: list.map(x => ({ id: x.id, qty: n(x.q.value), price: opt(x.p), cost: opt(x.c) })) });
    await draw(); toast('দাম সেভ হয়েছে');
  }) }, h('div', { class: 'scroll' }, h('table', {}, h('tr', {}, ['জিনিস', 'পরিমাণ', 'বিক্রি', 'কেনা'].map(t => h('th', {}, t))),
    list.map(x => h('tr', {}, h('td', {}, x.i.name, x.i.unit && h('small', {}, ` (${x.i.unit})`)), h('td', {}, x.q), h('td', {}, x.p), h('td', {}, x.c))))),
  h('small', {}, 'বাজারে না পেলে পরিমাণ ০ দিন। '), h('button', { class: 'btn plain', type: 'submit' }, 'ফর্দ সেভ করুন'));
}

async function bazar() {
  const list = await load(), sum = new Map(), use = list.filter(o => o.status === 'confirmed'), fresh = list.filter(o => o.status === 'new').length;
  for (const o of use) for (const i of o.items) if (i.qty > 0) {
    const k = i.product_id ? `${i.product_id}|${i.unit}` : 'x' + i.id;
    const s = sum.get(k) || { name: i.name, unit: i.unit, qty: 0, cost: 0, who: [], custom: !i.product_id };
    s.qty += i.qty; s.cost += Math.round((i.cost || 0) * i.qty); s.who.push(o.id); sum.set(k, s);
  }
  const all = [...sum.values()].sort((a, b) => a.custom - b.custom);
  return [dateBar(), fresh > 0 && h('p', { class: 'notice' }, `${bn(fresh)}টা অর্ডার এখনো নিশ্চিত হয়নি, সেগুলো এই লিস্টে নেই।`),
    all.length ? [h('section', { class: 'paper' }, h('h1', {}, 'মোট কিনতে হবে'), h('ul', {}, all.map(s => h('li', {}, h('span', { class: 'n' }, s.name, s.custom && ` (অর্ডার ${bn(s.who[0])})`), h('b', {}, qtyText(s.qty, s.unit)), h('span', { class: 'p' }, s.cost ? taka(s.cost) : ''))))),
      h('p', { class: 'grand' }, `আনুমানিক নগদ লাগবে ${taka(all.reduce((a, s) => a + s.cost, 0))}`), h('button', { class: 'btn plain', onclick: () => print() }, 'প্রিন্ট করুন')]
      : h('p', { class: 'empty' }, 'নিশ্চিত করা কোনো অর্ডার নেই।')];
}

function dialog(title, fields, save, after) {
  const d = h('dialog', {}, h('form', { onsubmit: act(async () => { await save(); d.close(); await refresh('সেভ হয়েছে'); after?.(); }) }, h('h2', {}, title), fields,
    h('div', { class: 'bar2' }, h('button', { class: 'btn', type: 'submit' }, 'সেভ করুন'), h('button', { class: 'btn plain', type: 'button', onclick: () => d.close() }, 'বন্ধ করুন'))));
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return d;
}
const check = (label, on) => { const i = h('input', { type: 'checkbox', checked: !!on }); return { i, el: h('label', { class: 'check' }, i, label) }; };
async function shrink(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('ছবিটা খোলা যাচ্ছে না, অন্য ছবি দিন'); });
  const k = Math.min(1, 640 / Math.max(img.width, img.height)), c = h('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .8));
}
const upload = async (kind, id, file) => { if (file) await api(`admin/photo/${kind}/${id}`, await shrink(file), { type: 'image/jpeg' }); };

const SIZE = / ?[০-৯.]+ (?:লিটার|মিলি|গ্রাম|কেজি|প্যাক)$/;
let pcat = '', pfind = '';
function products() {
  const edit = p => {
    const f = { name: inp(p.name, { required: true, placeholder: 'যেমন ধনে পাতা' }), cat: inp(p.cat, { required: true, list: 'cats' }), unit: inp(p.unit, { required: true, list: 'units' }), step: numInp(p.step), price: numInp(p.price), cost: numInp(p.cost), weight: numInp(p.weight), emoji: inp(p.emoji), grp: inp(p.grp, { list: 'grps', placeholder: 'যেমন সয়াবিন তেল' }) };
    const on = check('বিক্রি চালু', p.active), file = h('input', { type: 'file', accept: 'image/*' });
    // নতুন আইটেমে একক বদলালে ধাপ আর ওজন নিজে থেকেই মানানসই হয়
    if (!p.id) f.unit.addEventListener('input', () => { const kg = ['কেজি', 'লিটার'].includes(f.unit.value.trim()); f.step.value = f.unit.value.trim() === 'কেজি' ? 0.5 : 1; f.weight.value = kg ? 1 : 0.2; });
    const seen = h('div', { class: 'seen' }, p.id ? pic(p) : ''); file.addEventListener('change', () => { const x = file.files[0]; if (x) seen.replaceChildren(h('img', { src: URL.createObjectURL(x), alt: 'বাছাই করা ছবি' })); });
    dialog(p.id ? p.name : 'নতুন আইটেম', [field('নাম', f.name), h('div', { class: 'grid2' }, field('বিক্রির দাম', f.price), field('কেনা দাম', f.cost), field('একক (কেজি, হালি...)', f.unit), field('বিভাগ', f.cat)),
      h('datalist', { id: 'cats' }, [...new Set(D.products.map(x => x.cat))].map(c => h('option', { value: c }))), h('datalist', { id: 'units' }, ['কেজি', 'লিটার', 'হালি', 'ডজন', 'পিস', 'আঁটি', 'প্যাকেট', 'বোতল'].map(c => h('option', { value: c }))), h('datalist', { id: 'grps' }, [...new Set(D.products.map(x => x.grp).filter(Boolean))].map(c => h('option', { value: c }))), field('কোন জিনিসের রকম', f.grp, 'একই লেখা থাকলে কাস্টমার এক কার্ডের ভেতরে সব রকম পাবে। আলাদা রাখতে চাইলে খালি রাখুন'), field('ছবি', file, 'ক্যামেরায় তুলুন বা গ্যালারি থেকে দিন'), seen,
      h('div', { class: 'grid2' }, field('প্রতি চাপে কত বাড়বে', f.step), field('এককের ওজন, কেজি', f.weight), field('আইকন', f.emoji)), on.el],
    async () => {
      const r = await api('admin/products' + (p.id ? '/' + p.id : ''), { name: f.name.value, cat: f.cat.value, unit: f.unit.value, emoji: f.emoji.value, step: n(f.step.value), price: n(f.price.value), cost: n(f.cost.value), weight: n(f.weight.value), active: on.i.checked, grp: f.grp.value });
      p.id = r.id; await upload('product', r.id, file.files[0]);
    });
  };
  const cats = [...new Set(D.products.map(p => p.cat))], left = c => D.products.filter(p => p.cat === c && p.active && !p.checked).length, box = h('div');
  if (!cats.includes(pcat)) pcat = cats.find(c => left(c)) || cats[0];
  const paint = () => {
    const q = pfind.normalize('NFC').trim(), list = D.products.filter(p => q ? p.name.normalize('NFC').includes(q) : p.cat === pcat), groups = new Map(), thumbs = new Map(), lines = [];
    for (const p of list) { const k = p.grp || ''; groups.has(k) ? groups.get(k).push(p) : groups.set(k, [p]); }
    const line = p => {
      const cam = h('input', { type: 'file', accept: 'image/*', 'aria-label': `${p.name} এর ছবি দিন`, onchange: act(async () => {
        const f = cam.files[0]; if (!f) return;
        const blob = await shrink(f), base = x => x.name.replace(SIZE, ''), same = D.products.filter(x => x.id === p.id || (p.grp && x.grp === p.grp && !x.photo && base(x) === base(p) && SIZE.test(x.name)));
        for (const x of same) { await api(`admin/photo/product/${x.id}`, blob, { type: 'image/jpeg' }); x.photo = Date.now(); thumbs.get(x.id)?.(); }
        cam.value = ''; toast(same.length > 1 ? `ছবি বসেছে, ${bn(same.length)}টা মাপেই` : 'ছবি বসেছে');
      }) });
      const shot = h('label', { class: 'pic shot' }, cam, h('span', {}, photo(p)));
      thumbs.set(p.id, () => shot.lastChild.replaceChildren(photo(p)));
      const on = h('input', { type: 'checkbox', checked: !!p.active, 'aria-label': `${p.name} বিক্রি চালু`, onchange: () => { el.classList.toggle('off', !on.checked); } });
      const price = numInp(p.price, { 'aria-label': `${p.name} বিক্রির দাম` }), cost = numInp(p.cost, { 'aria-label': `${p.name} কেনা দাম` });
      const el = h('div', { class: 'pline' + (p.active ? '' : ' off') + (p.checked ? '' : ' new') }, shot, on, h('button', { type: 'button', class: 'name', onclick: () => edit({ ...p }) }, p.name, h('small', {}, `${p.unit}${p.checked ? '' : ', দাম মেলানো হয়নি'}`)), cost, price);
      lines.push(() => [p.id, n(price.value), n(cost.value), on.checked]);
      return el;
    };
    box.replaceChildren(h('form', { onsubmit: act(async () => {
      if (!confirm(`এই ${bn(lines.length)}টা জিনিসের দাম কি আপনি বাজারের সাথে মিলিয়ে দেখেছেন? সেভ করলে এই দামেই বিক্রি হবে।`)) return;
      await api('admin/prices', { items: lines.map(f => f()) }); await refresh('দাম সেভ হয়েছে'); scrollTo(0, 0);
    }) }, h('div', { class: 'phead' }, h('span', {}, 'ছবি'), h('span', {}, ''), h('span', {}, 'জিনিস'), h('span', {}, 'কেনা'), h('span', {}, 'বিক্রি')),
      h('div', { class: 'ptable' }, [...groups].map(([g, ps]) => [g ? h('div', { class: 'pgroup' }, h('h3', {}, g), h('button', { type: 'button', class: 'link', onclick: () => edit({ ...ps.at(-1), id: 0, photo: 0, name: g + ', ', price: '', cost: '', active: 1 }) }, '+ আরেক রকম')) : groups.size > 1 && h('div', { class: 'pgroup' }, h('h3', {}, 'একাই থাকে')), ps.map(line)])),
      list.length ? h('div', { class: 'psave' }, h('button', { type: 'submit', class: 'btn big' }, `দাম মিলিয়েছি, এই ${bn(lines.length)}টা সেভ করুন`)) : h('p', { class: 'empty' }, 'এই নামে কিছু নেই।')));
  };
  paint();
  const bad = D.products.filter(p => p.active && !p.checked).length;
  return [h('p', { class: 'hint' }, 'বাঁ পাশের ছবিতে চাপ দিলে ক্যামেরা খুলবে। প্যাকেটের ছবি তুললেই বসে যাবে, একই কোম্পানির অন্য মাপেও।'),
    bad > 0 && h('p', { class: 'notice' }, `${bn(bad)}টা জিনিসের দাম আন্দাজে বসানো। যেগুলো দোকানে নেই সেগুলোর টিক তুলে দিন, বাকিগুলোর দাম ঠিক করে সেভ করুন। দোকান খুললে শুধু সেভ করা জিনিস কাস্টমার দেখবে।`),
    h('div', { class: 'bar2' }, h('button', { class: 'btn', onclick: () => edit({ name: '', cat: pcat, unit: 'কেজি', step: 0.5, price: '', cost: '', weight: 1, emoji: '🛒', grp: '', active: 1 }) }, '+ নতুন আইটেম'),
      h('input', { type: 'search', placeholder: 'নাম লিখে খুঁজুন', 'aria-label': 'জিনিস খুঁজুন', value: pfind, oninput: e => { pfind = e.target.value; paint(); } })),
    h('div', { class: 'chips' }, cats.map(c => h('button', { type: 'button', 'aria-pressed': String(c === pcat && !pfind), onclick: () => { pcat = c; pfind = ''; draw(); } }, c + (left(c) ? ` (${bn(left(c))})` : ' ✓')))), box];
}
function packs() {
  const by = id => D.products.find(p => p.id === id), sum = items => items.reduce((t, [id, q]) => t + Math.round((by(id)?.price || 0) * (q || 0)), 0);
  const edit = k => {
    const name = inp(k.name, { required: true, maxlength: 60, placeholder: 'যেমন ৫০০ টাকার বাজার' }), note = inp(k.note, { maxlength: 100, placeholder: 'যেমন ছোট পরিবারের জন্য' }), on = check('কাস্টমারকে দেখান', k.active);
    const items = k.items.filter(([id]) => by(id)).map(x => [...x]), box = h('div', { class: 'packedit' }), total = h('p', { class: 'packsum' });
    const add = () => { total.textContent = `মোট ${taka(sum(items))}, জিনিসের চলতি দাম থেকে`; };
    const paint = () => {
      const pick = h('select', { 'aria-label': 'জিনিস যোগ করুন', onchange: e => { const p = by(Number(e.target.value)); if (p) { items.push([p.id, p.step < 1 ? 1 : p.step]); if (Math.abs(1 / p.step - Math.round(1 / p.step)) > 1e-6 && p.step < 1) items.at(-1)[1] = p.step; paint(); } } },
        h('option', { value: '' }, '+ জিনিস যোগ করুন'), D.products.filter(p => p.active && !items.some(([id]) => id === p.id)).map(p => h('option', { value: p.id }, `${p.name}, ${taka(p.price)} / ${p.unit}`)));
      box.replaceChildren(...items.map((x, i) => { const p = by(x[0]); return h('div', { class: 'packrow' }, h('span', {}, p.name, !p.active && h('i', { class: 'tag' }, 'বন্ধ')), numInp(x[1], { 'aria-label': `${p.name} কত ${p.unit}`, oninput: e => { x[1] = n(e.target.value); add(); } }), h('small', {}, p.unit), h('button', { type: 'button', class: 'link', onclick: () => { items.splice(i, 1); paint(); } }, 'বাদ')); }), pick);
      add();
    };
    paint();
    dialog(k.id ? k.name : 'নতুন প্যাকেজ', [field('প্যাকেজের নাম', name), field('ছোট করে কিছু কথা', note), box, total, on.el],
      () => api('admin/packages' + (k.id ? '/' + k.id : ''), { name: name.value, note: note.value, items, active: on.i.checked }));
  };
  return [h('p', { class: 'hint' }, 'কাস্টমার এক চাপে পুরো প্যাকেজ ব্যাগে নিতে পারে। দাম জিনিসের চলতি দাম থেকে নিজে বসে, আলাদা করে বদলাতে হয় না।'),
    h('div', { class: 'bar2' }, h('button', { class: 'btn', onclick: () => edit({ name: '', note: '', items: [], active: 1 }) }, '+ নতুন প্যাকেজ')),
    h('div', { class: 'plist' }, D.packages.map(k => h('button', { class: 'prow' + (k.active ? '' : ' off'), onclick: () => edit(k) }, by(k.items[0]?.[0]) ? pic(by(k.items[0][0])) : '', h('span', {}, h('b', {}, k.name), h('small', {}, `${bn(k.items.length)} পদ`)), !k.active && h('i', { class: 'tag' }, 'বন্ধ'), h('b', {}, taka(sum(k.items))))))];
}
function zones() {
  const edit = z => {
    const f = { village: inp(z.village, { required: true }), para: inp(z.para, { required: true }), km: numInp(z.km), charge: numInp(z.charge), urgent: numInp(z.urgent) }, on = check('ডেলিভারি চালু', z.active);
    dialog(z.id ? `${z.village}, ${z.para}` : 'নতুন এলাকা', [field('গ্রাম', f.village), field('পাড়া', f.para), h('div', { class: 'grid2' }, field('বাজার থেকে কিমি', f.km), field('ডেলিভারি চার্জ', f.charge), field('জরুরি চার্জ', f.urgent)), on.el],
      () => api('admin/zones' + (z.id ? '/' + z.id : ''), { village: f.village.value, para: f.para.value, km: n(f.km.value), charge: n(f.charge.value), urgent: n(f.urgent.value), active: on.i.checked }));
  };
  return [h('div', { class: 'bar2' }, h('button', { class: 'btn', onclick: () => edit({ active: 1 }) }, 'নতুন এলাকা')),
    D.zones.map(z => h('button', { class: 'prow' + (z.active ? '' : ' off'), onclick: () => edit(z) }, h('span', {}, h('b', {}, z.village), h('small', {}, `${z.para}, ${bn(z.km)} কিমি, জরুরি ${taka(z.urgent)}`)), !z.active && h('i', { class: 'tag' }, 'বন্ধ'), h('b', {}, taka(z.charge))))];
}
function riders() {
  const edit = r => {
    const name = inp(r.name, { required: true }), phone = inp(r.phone, { required: true, type: 'tel' }), file = h('input', { type: 'file', accept: 'image/*' }), on = check('কাজ করছে', r.active), code = check(r.id ? 'নতুন লগইন কোড দিন (আগের কোড বন্ধ হবে)' : 'লগইন কোড দিন', !r.id);
    let made;
    dialog(r.id ? r.name : 'নতুন লোক', [field('নাম', name), field('মোবাইল', phone), field('ছবি', file, 'ডেলিভারির আগে কাস্টমার এই ছবি দেখবে'), on.el, code.el],
      async () => { const x = await api('admin/riders' + (r.id ? '/' + r.id : ''), { name: name.value, phone: phone.value, active: on.i.checked, newCode: code.i.checked }); r.id = x.id; made = x.code; await upload('rider', x.id, file.files[0]); },
      () => { if (made) { const d = h('dialog', {}, h('h2', {}, `${name.value} এর লগইন কোড`), h('p', { class: 'secret' }, made), h('p', {}, `${location.origin}/rider এ গিয়ে এই কোড দেবে। কোডটা আর দেখা যাবে না, এখনই তাকে দিন।`), h('button', { class: 'btn', onclick: () => d.close() }, 'বুঝেছি')); document.body.append(d); d.showModal(); d.addEventListener('close', () => d.remove()); } });
  };
  return [h('div', { class: 'bar2' }, h('button', { class: 'btn', onclick: () => edit({ active: 1 }) }, 'নতুন লোক')),
    !D.riders.length && h('p', { class: 'empty' }, 'কেউ যোগ করা হয়নি। নিজে ডেলিভারি দিলে নিজেকেই যোগ করুন, কাস্টমার আপনার নাম ও ছবি দেখবে।'),
    D.riders.map(r => h('button', { class: 'prow' + (r.active ? '' : ' off'), onclick: () => edit({ ...r }) }, h('span', { class: 'pic' }, r.photo ? h('img', { src: `/api/admin/rider-photo/${r.id}?v=${r.photo}`, alt: '' }) : ''), h('span', {}, h('b', {}, r.name), h('small', {}, r.phone)), !r.active && h('i', { class: 'tag' }, 'বন্ধ')))];
}
async function report() {
  const from = new Date(Date.parse(D.today) - 29 * 86400000).toISOString().slice(0, 10), { days } = await api(`admin/report?from=${from}&to=${D.today}`);
  if (!days.length) return h('p', { class: 'empty' }, 'গত ৩০ দিনে কোনো ডেলিভারি শেষ হয়নি।');
  const profit = d => d.goods - d.cost + d.delivery, t = k => days.reduce((a, d) => a + d[k], 0);
  return [h('h1', {}, `৩০ দিনে লাভ ${taka(days.reduce((a, d) => a + profit(d), 0))}`), h('p', { class: 'hint' }, `${bn(t('orders'))}টা অর্ডার, বিক্রি ${taka(t('total'))}। তেল, মজুরি আর নষ্ট মালের খরচ এখান থেকে বাদ যায়নি।`),
    t('nocost') > 0 && h('p', { class: 'notice' }, `${bn(t('nocost'))}টা জিনিসের কেনা দাম বসানো হয়নি, তাই লাভ বেশি দেখাচ্ছে।`),
    h('div', { class: 'scroll' }, h('table', {}, h('tr', {}, ['দিন', 'অর্ডার', 'বিক্রি', 'মালে লাভ', 'ডেলিভারি', 'মোট লাভ'].map(x => h('th', {}, x))),
      days.map(d => h('tr', {}, h('td', {}, dateText(d.day)), h('td', {}, bn(d.orders)), h('td', {}, taka(d.total)), h('td', {}, taka(d.goods - d.cost)), h('td', {}, taka(d.delivery)), h('td', {}, h('b', {}, taka(profit(d))))))))];
}
function settings() {
  const r = D.rules, f = {}, t = (k, label, props, hint) => field(label, f[k] = inp(r[k], props), hint), time = { type: 'time', required: true }, num = { inputmode: 'numeric', required: true };
  const open = check('দোকান খোলা, অর্ডার নেব', r.open), urgent = check('জরুরি ডেলিভারি নেব', r.urgentOn);
  const token = h('input', { type: 'password', autocomplete: 'off' }), chat = h('input', { inputmode: 'numeric' });
  return h('div', { class: 'settings' },
    h('form', { onsubmit: act(async () => {
      const b = { open: open.i.checked, urgentOn: urgent.i.checked };
      for (const k in f) b[k] = ['minOrder', 'freeOver', 'heavyKg', 'heavyFee', 'loyalEvery'].includes(k) ? n(f[k].value) : f[k].value;
      await api('admin/settings', b); await refresh('সেটিংস সেভ হয়েছে');
    }) }, open.el, t('phone', 'অর্ডারের ফোন ও WhatsApp', { required: true, type: 'tel' }), t('notice', 'কাস্টমারের জন্য নোটিশ', { maxlength: 200 }),
      h('div', { class: 'grid2' }, t('bkash', 'bKash নম্বর', { type: 'tel' }), t('nagad', 'Nagad নম্বর', { type: 'tel' })), h('p', { class: 'hint' }, 'নম্বর না দিলে কাস্টমার শুধু হাতে নগদ দেখবে।'),
      h('div', { class: 'grid2' }, t('minOrder', 'সর্বনিম্ন অর্ডার', num), t('freeOver', 'এত টাকায় ডেলিভারি ফ্রি (০ = বন্ধ)', num), t('heavyKg', 'এত কেজির বেশি হলে ভারী', num), t('heavyFee', 'ভারী মালের বাড়তি চার্জ', num), t('loyalEvery', 'এতটা ডেলিভারির পর একবার ফ্রি (০ = বন্ধ)', num)),
      h('div', { class: 'grid2' }, t('amTime', 'সকালের রাউন্ড', time), t('amCutoff', 'সকালের অর্ডার নেওয়া শেষ', time), t('pmTime', 'বিকালের রাউন্ড', time), t('pmCutoff', 'বিকালের অর্ডার নেওয়া শেষ', time)),
      urgent.el, h('div', { class: 'grid2' }, t('urgentFrom', 'জরুরি শুরু', time), t('urgentTo', 'জরুরি শেষ', time)), h('button', { class: 'btn big', type: 'submit' }, 'সেটিংস সেভ করুন')),
    h('form', { onsubmit: act(async () => { await api('admin/telegram', { token: token.value.trim(), chat: chat.value.trim() }); await refresh('Telegram চালু হয়েছে, মেসেজ দেখুন'); }) },
      h('fieldset', {}, h('legend', {}, 'Telegram নোটিফিকেশন'), h('p', { class: 'hint' }, D.telegramOn ? 'চালু আছে।' : 'বন্ধ আছে। @BotFather থেকে bot বানিয়ে token দিন।'), field('Bot token', token), field('Chat ID', chat)),
      h('div', { class: 'bar2' }, h('button', { class: 'btn', type: 'submit' }, 'চালু করে টেস্ট মেসেজ পাঠান'), D.telegramOn && h('button', { class: 'btn red', type: 'button', onclick: act(async () => { await api('admin/telegram', {}); await refresh('Telegram বন্ধ হয়েছে'); }) }, 'বন্ধ করুন'))),
    h('button', { class: 'btn plain', onclick: act(async () => { await api('admin/logout', {}); login(); }) }, 'লগআউট'));
}
async function reviews() {
  const r = await api('admin/reviews');
  if (!r.n) return h('p', { class: 'empty' }, 'এখনো কোনো রিভিউ আসেনি। জিনিস পৌঁছানোর পর কাস্টমার নিজের অর্ডারের পাতা থেকে দেয়।');
  return [h('p', { class: 'score' }, h('strong', {}, bn(r.avg)), h('span', {}, stars(r.avg), h('small', {}, `${bn(r.n)}টা রিভিউ`))),
    h('p', { class: 'hint' }, 'গালি বা কারও ব্যক্তিগত তথ্য থাকলে লেখা লুকান। লুকালেও তারা গড়ে থাকবে।'),
    r.list.map(x => {
      const reply = inp(x.reply, { maxlength: 500 });
      return h('article', { class: 'order' }, h('header', {}, h('div', {}, h('b', {}, `#${bn(x.order_id)} ${x.name}`), h('p', {}, `${x.area}, ${ago(x.at)}`)), stars(x.stars)),
        x.text ? h('p', {}, x.text) : h('p', { class: 'hint' }, 'শুধু তারা দিয়েছে, কিছু লেখেনি'), x.hidden > 0 && h('span', { class: 'tag warn' }, 'লেখা লুকানো আছে'),
        x.text && h('form', { onsubmit: act(async () => { await api('admin/reviews/' + x.order_id, { reply: reply.value }); toast('উত্তর সেভ হয়েছে'); }) }, field('আপনার উত্তর, সবাই দেখবে', reply), h('div', { class: 'acts' }, h('button', { class: 'btn', type: 'submit' }, 'উত্তর দিন'),
          h('button', { class: 'btn plain', type: 'button', onclick: act(async () => { await api('admin/reviews/' + x.order_id, { hidden: !x.hidden }); await draw(); }) }, x.hidden ? 'লেখা দেখান' : 'লেখা লুকান'))),
        h('p', {}, h('a', { href: 'tel:' + x.phone }, 'কাস্টমারকে কল করুন')));
    })];
}
const VIEWS = { packs, reviews, orders, bazar, products, zones, riders, report, settings };
start().catch(e => e.status === 401 ? login() : show(h('p', { class: 'empty' }, e.message)));
