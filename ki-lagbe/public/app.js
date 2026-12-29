import { h, $, bn, taka, qtyText, dateText, clock, SLOT, PAY, api, toast, act, field, store, pic, ago, STATUS, point, GPS, whereAmI, stars, accText } from './common.js';
import { quote, normPhone } from './logic.js';
import { scooter, icon, tick, bagBack, bagFront, bagFull } from './scooter.js';
import { askHome } from './home.js';
import { liveMap, pinMap } from './map.js';
import { drawNav } from './nav.js';
import { zoneAt, landmark } from './places.js';
import { intro } from './intro.js';
import { appCard } from './install.js';
import { scene, dayPart } from './scene.js';

let loc = null, loyal = null;
let S, cat = 'সব', find = '';
let cart = store.get('cart', { items: {}, extra: [] });
let form = store.get('form', {});
const saveCart = () => { store.set('cart', cart); drawBar(); };
const rows = () => S.products.filter(p => cart.items[p.id]).map(p => ({ ...p, qty: cart.items[p.id] }));
const count = () => rows().length + cart.extra.length;
const zone = () => S.zones.find(z => z.id === form.zone);
const slot = () => S.slots.find(s => s.id === form.slot);
const bill = () => quote([...rows(), ...cart.extra.map(() => ({ price: null, qty: 1 }))], zone() || { charge: 0, urgent: 0 }, slot()?.slot === 'urgent', S.rules, loyal?.free > 0);
const wa = p => 'https://wa.me/88' + p;

function setQty(p, q) {
  q = Math.round(q / p.step) * p.step;
  q = Math.round(q * 1000) / 1000;
  if (q > 0) cart.items[p.id] = Math.min(q, 200); else delete cart.items[p.id];
  saveCart();
}
// small: ছবির কোনায় বসা গোল যোগ চিহ্ন, নিলে সেটাই লম্বা হয়ে কমানো-বাড়ানো হয়
function stepper(p, after, small) {
  const box = h('div', { class: 'step' + (small ? ' small' : '') });
  const draw = focus => {
    const q = cart.items[p.id] || 0;
    const go = d => e => {
      const src = d > 0 && e.currentTarget.closest('.opt:not(.plain),article,.detail')?.querySelector('.pic')?.firstElementChild, had = count();
      setQty(p, q + d * p.step); draw(d); after?.();
      if (src) intoBag(src, !q, had);
    };
    box.classList.toggle('has', q > 0);
    box.replaceChildren(...(q ? [
      h('button', { type: 'button', 'aria-label': `${p.name} কমান`, onclick: go(-1) }, '−'),
      h('b', {}, qtyText(q, p.unit)),
      h('button', { type: 'button', 'aria-label': `${p.name} বাড়ান`, onclick: go(1) }, '+'),
    ] : [h('button', { type: 'button', class: 'add', 'aria-label': `${p.name} ব্যাগে নিন`, onclick: go(1) }, small ? '+' : 'ব্যাগে নিন')]));
    if (focus) box.querySelector(focus > 0 ? 'button:last-child' : 'button').focus({ preventScroll: true });
  };
  draw();
  return box;
}

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// নতুন জিনিস নিলে "কি লাগবে" লেখা ব্যাগটা উপরে আসে, জিনিস ভেতরে ঢোকে, তারপর ব্যাগ নিচের কোনায় গিয়ে বসে।
// পরিমাণ বাড়ালে, বা ব্যাগ তখনো ব্যস্ত থাকলে, জিনিসটা সোজা কোনার ব্যাগে যায়
let busy = false;
async function intoBag(src, isNew, had, a = src.getBoundingClientRect()) {
  const corner = $('#bar .b-full');
  if (!corner || calm) return;
  const c = corner.getBoundingClientRect(), item = src.cloneNode(true);
  item.classList.add('b-item');
  Object.assign(item.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  const stage = h('div', { class: 'bagshow', popover: 'manual', 'aria-hidden': 'true' }), show = isNew && !busy;
  const W = 150, H = 165, x = (innerWidth - W) / 2, y = Math.max(70, innerHeight * .16);
  const at = (l, t, s) => `translate(${l}px,${t}px) scale(${s})`, home = at(c.left, c.top, c.width / W), up = at(x, y, 1);
  // জিনিসের মাঝখানটা (px,py) জায়গায় নেয়, চওড়া হয় w
  const to = (px, py, w) => `translate(${px - a.left - a.width / 2}px,${py - a.top - a.height / 2}px) scale(${w / a.width})`;
  const run = (el, frames, duration, easing = 'ease-in-out') => el.animate(frames, { duration, easing, fill: 'forwards' }).finished;
  const parts = show ? [bagBack(), bagFront()] : [], both = (...k) => Promise.all(parts.map(b => run(b, ...k)));
  stage.append(...(show ? [parts[0], item, parts[1]] : [item]));
  document.body.append(stage); stage.showPopover?.();
  try {
    if (show) {
      busy = true; $('#bar').classList.add('away');
      const come = both([{ transform: had ? home : at(x, -H - 20, 1) }, { transform: up }], 380, 'cubic-bezier(.2,1.3,.4,1)');
      await run(item, [{ transform: 'none' }, { transform: 'scale(1.06)', offset: .35 }, { transform: to(x + W / 2, y - 24, 76) }], 620);
      await come;
      item.classList.add('in');
      await run(item, [{ transform: to(x + W / 2, y - 24, 76) }, { transform: to(x + W / 2, y + 108, 66) }], 260, 'ease-in');
      item.remove();
      await both([{ transform: up }, { transform: at(x - 6, y + 10, 1) + ' scale(1.08,.92)' }, { transform: up }], 200);
      await both([{ transform: up }, { transform: home }], 430, 'cubic-bezier(.5,0,.3,1)');
    } else await run(item, [{ transform: 'none', opacity: 1 }, { transform: to(c.left + c.width / 2, c.top + c.height / 2, 18), opacity: .7 }], 450, 'cubic-bezier(.5,0,.7,.4)');
  } finally {
    stage.remove();
    if (show) { busy = false; $('#bar').classList.remove('away'); }
    $('#bar .b-full')?.animate([{ transform: 'scale(1.2)' }, { transform: 'none' }], 240);
  }
}
function detail(p) {
  const total = h('b'), after = () => { const q = cart.items[p.id]; total.textContent = q ? `মোট ${taka(Math.round(q * p.price))}` : ''; draw?.(); };
  const d = h('dialog', { class: 'detail', 'aria-label': p.name, onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove() },
    h('button', { type: 'button', class: 'close', 'aria-label': 'বন্ধ করুন', onclick: () => d.close() }, '×'), h('div', { class: tone(p.cat) }, pic(p)),
    h('div', { class: 'about' }, h('h2', {}, p.name), h('p', { class: 'price' }, h('b', {}, taka(p.price)), ` / ${p.unit}`),
      h('p', { class: 'hint' }, `প্রতি চাপে ${qtyText(p.step, p.unit)}। হাতে পেয়ে দেখে নেবেন।`),
      h('div', { class: 'buy' }, stepper(p, after), total)));
  const draw = redraw; after(); document.body.append(d); d.showModal();
}
let redraw = null, repack = null, refree = null;

// ---------- বাজার প্যাকেজ: এক চাপে সব জিনিস ব্যাগে, পরে ব্যাগ থেকে কমানো-বাড়ানো যায় ----------
// বন্ধ থাকা জিনিস বাদ দিয়ে দেখাই। দাম সবসময় চলতি দাম থেকে
const packs = () => (S.packages || []).map(k => {
  const items = k.items.map(([id, qty]) => ({ p: S.products.find(p => p.id === id), qty })).filter(x => x.p);
  return { ...k, items, total: items.reduce((t, x) => t + Math.round(x.p.price * x.qty), 0) };
}).filter(k => k.items.length > 1);
const hasPack = k => k.items.every(x => (cart.items[x.p.id] || 0) >= x.qty);
const collage = k => h('div', { class: 'collage' }, k.items.slice(0, 4).map(x => pic(x.p)));
function takePack(k, src) {
  const had = count(), at = src.getBoundingClientRect(); // ব্যাগ বদলালে কার্ড নতুন করে আঁকা হয়, তাই আগেই মেপে রাখি
  for (const x of k.items) setQty(x.p, (cart.items[x.p.id] || 0) + x.qty);
  redraw?.(); intoBag(src, true, had, at);
  toast(`${bn(k.items.length)} পদ ব্যাগে উঠেছে`);
}
const packBtn = (k, src, after) => hasPack(k) ? h('a', { class: 'btn plain', href: '#fordo' }, 'ব্যাগে আছে')
  : h('button', { type: 'button', class: 'btn', onclick: () => { takePack(k, src()); after?.(); } }, 'প্যাকেজ নিন');
function packDetail(k) {
  const foot = h('div', { class: 'packfoot' }), top = collage(k);
  const paint = () => foot.replaceChildren(h('b', {}, taka(k.total)), packBtn(k, () => top, paint));
  const d = h('dialog', { class: 'detail', 'aria-label': k.name, onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove() },
    h('button', { type: 'button', class: 'close', 'aria-label': 'বন্ধ করুন', onclick: () => d.close() }, '×'), top,
    h('div', { class: 'about' }, h('h2', {}, k.name), k.note && h('p', { class: 'hint' }, k.note),
      h('ul', { class: 'packlist' }, k.items.map(x => h('li', {}, h('span', {}, x.p.name), h('span', {}, qtyText(x.qty, x.p.unit)), h('b', {}, taka(Math.round(x.p.price * x.qty)))))),
      h('p', { class: 'hint' }, 'কোনোটা না লাগলে বা কমবেশি চাইলে ব্যাগে গিয়ে বদলে নিন।'), foot));
  paint(); document.body.append(d); d.showModal();
}
function packStrip() {
  const box = h('section', { class: 'packs' });
  repack = () => {
    const list = find || cat !== 'সব' ? [] : packs(), at = box.querySelector('.strip')?.scrollLeft || 0;
    box.replaceChildren(...(list.length ? [h('h2', {}, 'বাজার প্যাকেজ'), h('div', { class: 'strip' }, list.map(k => {
      const art = collage(k);
      return h('article', { class: 'pack' }, h('button', { type: 'button', class: 'packopen', 'aria-label': `${k.name}, কী কী আছে দেখুন`, onclick: () => packDetail(k) }, art, h('h3', {}, k.name), h('p', {}, `${bn(k.items.length)} পদ একসাথে${S.rules.freeOver > 0 && k.total >= S.rules.freeOver ? ', ডেলিভারি ফ্রি' : ''}`)),
        h('div', { class: 'packend' }, h('b', {}, taka(k.total)), packBtn(k, () => art)));
    }))] : []));
    if (at) box.querySelector('.strip').scrollLeft = at;
  };
  repack();
  return box;
}

function addExtra(t) {
  t = t.trim().slice(0, 100);
  if (!t) return false;
  if (cart.extra.length >= 20) { toast('আর লেখা যাবে না, বাকিটা ফোনে বলুন', true); return false; }
  cart.extra.push(t); saveCart(); toast(`ব্যাগে লেখা হলো: ${t}`);
  return true;
}

const inShop = () => !location.hash || location.hash.startsWith('#k=');
function drawBar() {
  const n = count();
  drawNav(n); repack?.(); refree?.();
  $('#bar').replaceChildren(...(n && inShop() ? [h('a', { class: 'openlist', href: '#fordo', 'aria-label': `ব্যাগ দেখুন, ${bn(n)} পদ, ${taka(bill().subtotal)}` },
bagFull(), h('span', {}, h('b', {}, taka(bill().subtotal)), h('small', {}, `${bn(n)} পদ, দেখুন`)))] : []));
}

const first = () => (form.name || '').trim().split(/\s+/)[0].slice(0, 14);

const reviewItem = r => h('li', {}, h('p', { class: 'who' }, stars(r.stars), h('b', {}, r.name), h('small', {}, `${r.village}, ${ago(r.at)}`)), h('p', {}, r.text), r.reply && h('p', { class: 'reply' }, h('b', {}, 'দোকানের উত্তর: '), r.reply));
const score = r => h('p', { class: 'score' }, h('strong', {}, bn(r.avg)), h('span', {}, stars(r.avg), h('small', {}, `${bn(r.n)}টা রিভিউ`)));
async function reviewsView() {
  const r = await api('reviews');
  return [h('h1', {}, 'কাস্টমারের রিভিউ'), r.n ? score(r) : h('p', { class: 'empty' }, 'এখনো কেউ রিভিউ দেননি।'), h('p', { class: 'hint' }, 'যাঁর হাতে জিনিস পৌঁছেছে, শুধু তিনিই রিভিউ দিতে পারেন।'),
    h('ul', { class: 'reviews' }, r.list.map(reviewItem)), h('a', { class: 'back', href: '#' }, 'বাজারে ফিরুন')];
}
// জিনিস পৌঁছানোর পর অর্ডারের পাতায় তারা দেওয়ার ঘর
function reviewBox(token, old) {
  const WORD = ['', 'খুব খারাপ', 'ভালো না', 'মোটামুটি', 'ভালো', 'খুব ভালো'], box = h('section', { class: 'rate' });
  const form = () => {
    let n = old?.stars || 0;
    const word = h('p', { class: 'word', 'aria-live': 'polite' }), msg = h('textarea', { maxlength: 500, rows: 3, placeholder: 'যেমন সবজি তাজা ছিল, সময়মতো এসেছে' }); msg.value = old?.text || '';
    const row = h('div', { class: 'pickstars', role: 'radiogroup', 'aria-label': 'কয় তারা দেবেন' }, [1, 2, 3, 4, 5].map(i => h('label', {}, h('input', { type: 'radio', name: 'stars', value: i, checked: i === n, 'aria-label': `${bn(i)} তারা, ${WORD[i]}`, onchange: () => { n = i; paint(); } }), h('i', {}, '★'))));
    const paint = () => { row.querySelectorAll('i').forEach((x, i) => { x.className = i < n ? 'on' : ''; }); word.textContent = WORD[n] || 'তারায় চাপুন'; };
    paint();
    box.replaceChildren(h('h2', {}, 'বাজার কেমন লাগল?'), h('form', { onsubmit: act(async () => {
      if (!n) throw new Error('কয়টা তারা দেবেন, আগে চাপুন');
      old = { ...old, stars: n, text: msg.value.trim() };
      await api(`orders/${token}/review`, { stars: n, text: old.text }); done(); toast('ধন্যবাদ, রিভিউ পেয়েছি');
      S = await api('shop').catch(() => S);
    }) }, row, word, field('কিছু বলতে চাইলে', msg, 'আপনার নামের প্রথম অংশ আর গ্রামের নামসহ সবাই দেখতে পাবে'), h('button', { type: 'submit', class: 'btn big' }, 'রিভিউ পাঠান')));
  };
  const done = () => box.replaceChildren(h('h2', {}, 'আপনার রিভিউ'), stars(old.stars), ...[old.text && h('p', {}, old.text), old.reply && h('p', { class: 'reply' }, h('b', {}, 'দোকানের উত্তর: '), old.reply), h('button', { type: 'button', class: 'link', onclick: form }, 'বদলান')].filter(Boolean));
  if (old) done(); else form();
  return box;
}

// ---------- উপহার: কয়েকটা ডেলিভারির পর একবার ফ্রি ----------
async function getLoyal() {
  const tokens = store.get('mine', []).map(m => m.token), phone = normPhone(form.phone);
  loyal = S.rules.loyalEvery && tokens.length && phone ? (await api('loyalty', { phone, tokens }).catch(() => ({}))).loyal || null : null;
  return loyal;
}
function loyalCard() {
  const n = S.rules.loyalEvery, box = h('section', { class: 'loyal' });
  if (!n) return null;
  const paint = l => {
    const free = l?.free > 0, on = free ? n : l?.step || 0;
    box.className = 'loyal' + (free ? ' won' : '');
    box.replaceChildren(h('h2', {}, free ? `আপনার ${bn(l.free)} বার ডেলিভারি ফ্রি!` : `${bn(n)}টা ডেলিভারি নিলে একবার ডেলিভারি ফ্রি`),
      h('p', {}, free ? 'পরের অর্ডারে নিজে থেকেই বসে যাবে' : on ? `আর ${bn(n - on)}টা বাকি` : 'প্রতিটা অর্ডার পৌঁছালে একটা ঘর ভরবে'),
      ...(n <= 12 ? [h('div', { class: 'stamps', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => h('i', { class: i < on ? 'on' : '' }, i === n - 1 ? 'ফ্রি' : bn(i + 1))))] : []));
  };
  paint(loyal); getLoyal().then(paint);
  return box;
}

// ---------- একই জিনিসের সব কোম্পানি বা রকম এক কার্ডে ----------
const norm = t => t.normalize('NFC').toLowerCase().trim();
const optName = p => p.grp && p.name.startsWith(p.grp + ', ') ? p.name.slice(p.grp.length + 2) : p.name;
// পাশাপাশি না থাকলেও এক দলের জিনিস এক জায়গায় আনে। একটাই থাকলে সেটা সাধারণ কার্ড
function bunch(list) {
  const m = new Map();
  for (const p of list) { const k = p.grp || 'id' + p.id; m.has(k) ? m.get(k).push(p) : m.set(k, [p]); }
  return [...m.values()].map(ps => ps.length > 1 ? { grp: ps[0].grp, ps } : ps[0]);
}
const SIZE = /([০-৯.]+ (?:লিটার|মিলি|গ্রাম|কেজি|প্যাক))$/;
function options(g) {
  let size = '';
  const sizes = [...new Set(g.ps.map(p => p.name.match(SIZE)?.[1]).filter(Boolean))], many = new Set(g.ps.map(p => p.photo || p.img)).size > 1;
  const total = h('b'), foot = h('span'), list = h('ul', { class: 'opts' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'মাপ' }), draw = redraw;
  const sum = () => { const mine = g.ps.filter(p => cart.items[p.id]); total.textContent = taka(mine.reduce((t, p) => t + Math.round(p.price * cart.items[p.id]), 0)); foot.textContent = mine.length ? `${bn(mine.length)} রকম নিয়েছেন` : 'এখনো কিছু নেননি'; };
  const after = () => { sum(); draw?.(); };
  const paint = () => {
    chips.replaceChildren(...(g.ps.length > 6 && sizes.length > 1 ? ['', ...sizes].map(x => h('button', { type: 'button', 'aria-pressed': String(x === size), onclick: () => { size = x; paint(); } }, x || 'সব মাপ')) : []));
    list.replaceChildren(...g.ps.filter(p => !size || p.name.endsWith(size)).map(p => h('li', { class: 'opt' + (many ? '' : ' plain') }, many && h('span', { class: tone(p.cat) }, pic(p)),
      h('span', { class: 'n' }, h('b', {}, optName(p)), h('small', {}, `${taka(p.price)} / ${p.unit}`)), stepper(p, after))));
  };
  const d = h('dialog', { class: 'detail sheet', 'aria-label': g.grp, onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove() },
    h('button', { type: 'button', class: 'close', 'aria-label': 'বন্ধ করুন', onclick: () => d.close() }, '×'),
    h('div', { class: 'sheethead' }, h('span', { class: tone(g.ps[0].cat) }, pic(g.ps[0])), h('span', {}, h('h2', {}, g.grp), h('p', {}, `${bn(g.ps.length)} রকম আছে, যেটা লাগে সেটা নিন`))),
    chips, list, h('div', { class: 'sheetfoot' }, h('span', {}, total, foot), h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'হয়ে গেছে')));
  paint(); sum(); document.body.append(d); d.showModal();
}
// ছবির পেছনের রং বিভাগ দেখে, তাই না পড়েও বোঝা যায় কোন তাকে আছি
const TONE = { 'সবজি': 'veg', 'মাছ': 'fish', 'মাংস-ডিম': 'meat', 'চাল-ডাল': 'grain', 'তেল-মসলা': 'spice', 'চা-নাশতা': 'snack', 'ফল': 'fruit', 'ঘরের জিনিস': 'home' };
const tone = c => 'pic t-' + (TONE[c] || 'veg');
function card(x) {
  if (!x.ps) return h('article', {}, h('div', { class: 'tile' }, h('button', { type: 'button', class: tone(x.cat), 'aria-label': `${x.name} বড় করে দেখুন`, onclick: () => detail(x) }, pic(x)), stepper(x, null, true)),
    h('h3', {}, x.name), h('p', { class: 'price' }, h('b', {}, taka(x.price)), ` / ${x.unit}`));
  const n = x.ps.filter(p => cart.items[p.id]).length, open = () => options(x), low = Math.min(...x.ps.map(p => p.price));
  return h('article', { class: 'many' }, h('div', { class: 'tile' }, h('button', { type: 'button', class: tone(x.ps[0].cat), 'aria-label': `${x.grp}, ${bn(x.ps.length)} রকম দেখুন`, onclick: open }, pic(x.ps[0])),
    h('button', { type: 'button', class: 'choose' + (n ? ' on' : ''), onclick: open }, n ? `${bn(n)} রকম নিয়েছেন` : `${bn(x.ps.length)} রকম`)), h('h3', {}, x.grp), h('p', { class: 'price' }, h('b', {}, taka(low)), ' থেকে'));
}

const CATS = ['সবজি', 'মাছ', 'মাংস-ডিম', 'চাল-ডাল', 'তেল-মসলা', 'চা-নাশতা', 'ফল', 'ঘরের জিনিস'];
const FACE = { 'সবজি': 6, 'মাছ': 16, 'মাংস-ডিম': 15, 'চাল-ডাল': 19, 'তেল-মসলা': 26, 'চা-নাশতা': 28, 'ফল': 33, 'ঘরের জিনিস': 29 };
const toCat = c => '#k=' + encodeURIComponent(c);
const HELLO = { am: 'শুভ সকাল', noon: 'শুভ দুপুর', eve: 'শুভ বিকাল', night: 'শুভ সন্ধ্যা' };
// এখন অর্ডার দিলে কোন রাউন্ডে যাবে
const nextRound = () => { const s = S.slots.find(s => s.slot !== 'urgent'); return s && `এখন অর্ডার দিলে ${s.day ? 'কাল' : 'আজ'} ${SLOT[s.slot]} ${clock(s.time)} রাউন্ডে যাবে`; };

function freeBar() {
  const box = h('section', { class: 'freebar' });
  refree = () => {
    const goal = S.rules.freeOver, have = bill().subtotal, left = goal - have, low = Math.min(...S.zones.map(z => z.charge));
    if (!goal) return box.replaceChildren(h('h2', {}, `ডেলিভারি মাত্র ${taka(low)} থেকে`));
    const bar = h('i', {}, scooter()); bar.style.width = `calc(3.4rem + (100% - 3.4rem) * ${Math.min(1, have / goal)})`;
    box.replaceChildren(h('h2', {}, left <= 0 ? 'আপনার ডেলিভারি ফ্রি!' : have ? `আর ${taka(left)} টাকার নিলেই ডেলিভারি ফ্রি` : `${taka(goal)} টাকার বাজারে ডেলিভারি ফ্রি`),
      h('p', {}, left <= 0 ? 'ব্যাগে গিয়ে অর্ডার দিন' : `নাহলে মাত্র ${taka(low)} থেকে`), h('div', { class: 'road2', 'aria-hidden': 'true' }, bar));
  };
  refree();
  return box;
}
function home(want) {
  const all = [...new Set(S.products.map(p => p.cat))], cats = [...CATS.filter(c => all.includes(c)), ...all.filter(c => !CATS.includes(c))];
  cat = cats.includes(want) ? want : 'সব';
  const face = c => { const own = S.products.filter(p => p.cat === c); return pic(own.find(p => p.id === FACE[c]) || own[0]); };
  const list = h('div'), part = dayPart();
  const link = c => h('a', { href: c === 'সব' ? '#' : toCat(c), 'aria-current': c === cat ? 'true' : null }, h('span', {}, c === 'সব' ? h('img', { src: '/logo.svg', alt: '' }) : face(c)), h('b', {}, c));
  const block = c => h('a', { href: toCat(c), class: tone(c).slice(4) }, h('b', {}, c), face(c));
  const tiles = h('nav', { class: 'tiles', 'aria-label': 'বিভাগ' }, cats.map(block)), rail = h('nav', { class: 'rail', 'aria-label': 'বিভাগ' }, ['সব', ...cats].map(link));
  const box = h('input', { id: 'find', type: 'search', placeholder: 'যেমন আলু, ডিম, রূপচাঁদা তেল', value: find, maxlength: 100, autocomplete: 'off', oninput: e => { find = e.target.value; draw(); } });
  const hero = h('section', { class: 'hero night' }, h('div', { class: 'sky' }, h('p', {}, HELLO[part] + (first() ? `, ${first()}` : '')), h('label', { for: 'find' }, 'আজ কি লাগবে?'),
    S.rules.open && nextRound() && h('p', { class: 'round' }, nextRound())), scene(), h('div', { class: 'rider' }, scooter()), h('div', { class: 'findbox' }, icon('find'), box));
  const last = store.get('last'), mine = store.get('mine', []);
  const strip = packStrip(), top = h('div', { class: 'top2' }, tiles, freeBar(),
    (last || mine.length > 0) && h('div', { class: 'quick' },
      mine.length > 0 && h('a', { href: '#t=' + mine[0].token }, `অর্ডার ${bn(mine[0].id)} কোথায়?`),
      last && h('button', { type: 'button', onclick: () => {
        const ok = last.items.filter(([id]) => S.products.some(p => p.id === id));
        cart = { items: Object.fromEntries(ok), extra: [...last.extra] }; saveCart(); location.hash = 'fordo';
        if (ok.length < last.items.length) toast('কিছু জিনিস এখন নেই, বাকিগুলো ব্যাগে তুলেছি');
      } }, 'আগের বাজার আবার দিন')), appCard(), strip);
  const end = h('div', {}, loyalCard(),
    S.reviews?.n > 0 && h('section', { class: 'said' }, h('h2', {}, 'কাস্টমাররা যা বলছেন'), score(S.reviews), h('ul', { class: 'reviews' }, S.reviews.list.map(reviewItem)), h('a', { class: 'back', href: '#reviews' }, 'সব রিভিউ দেখুন')),
    h('ul', { class: 'facts' }, h('li', {}, h('b', {}, 'হাতে পেয়ে টাকা'), 'আগে দেখে নিন, তারপর দিন'),
      h('li', {}, h('b', {}, 'দিনে দুইবার ডেলিভারি'), `সকাল ${clock(S.rules.amTime)}, বিকাল ${clock(S.rules.pmTime)}`),
      h('li', {}, h('b', {}, 'কোড মিলিয়ে ডেলিভারি'), 'জিনিস অন্যের হাতে যায় না')));
  const shelf = c => {
    const xs = bunch(S.products.filter(p => p.cat === c));
    return h('section', { class: 'shelf' }, h('header', {}, h('h2', {}, c), h('a', { href: toCat(c) }, `সব ${bn(xs.length)}টা`)), h('div', { class: 'strip' + (c === cats[0] && xs.length > 7 ? ' two' : ''), 'data-c': c }, xs.slice(0, c === cats[0] ? 12 : 8).map(card)));
  };
  const draw = () => {
    repack?.();
    const q = norm(find), browse = !!q || cat !== 'সব';
    hero.classList.toggle('slim', browse); top.hidden = end.hidden = browse; rail.hidden = !browse || !!q;
    if (!browse) {
      const at = Object.fromEntries([...list.querySelectorAll('.strip')].map(s => [s.dataset.c, s.scrollLeft]));
      list.className = 'shelves'; list.replaceChildren(...cats.map(shelf));
      list.querySelectorAll('.strip').forEach(s => { if (at[s.dataset.c]) s.scrollLeft = at[s.dataset.c]; });
      return;
    }
    // নাম খুঁজলে: পুরো দল মিললে দলের কার্ড, শুধু একটা কোম্পানি মিললে সেটাই আলাদা দেখাই
    const show = !q ? bunch(S.products.filter(p => p.cat === cat)) : bunch(S.products).flatMap(x => {
      if (!x.ps) return norm(x.name).includes(q) ? [x] : [];
      return norm(x.grp).includes(q) ? [x] : x.ps.filter(p => norm(p.name).includes(q));
    });
    list.className = 'goods';
    list.replaceChildren(...(q ? [] : [h('h1', {}, cat)]), ...show.map(card),
      ...(q ? [h('button', { type: 'button', class: 'writein', onclick: () => { if (addExtra(find)) { find = ''; box.value = ''; draw(); } } }, h('b', {}, `“${find.trim()}”`), show.length ? ' অন্য রকম লাগলে এখানে চাপুন, ব্যাগে লিখে দিচ্ছি' : ' লিস্টে নেই। চাপুন, ব্যাগে লিখে দিচ্ছি')] : []));
  };
  draw(); redraw = draw;
  return [hero,
    !S.rules.open && h('p', { class: 'notice' }, h('b', {}, 'দোকান এখন বন্ধ। '), 'দাম দেখে রাখতে পারেন, অর্ডার নেওয়া শুরু হলে এখান থেকেই দিতে পারবেন।'),
    S.rules.notice && h('p', { class: 'notice' }, S.rules.notice),
    top, rail, list, end];
}

// নিজের বাড়ির জায়গাটা এই ফোনেই থাকে, ম্যাপে ঘরের চিহ্ন দেখাতে
const keepHome = (token, p) => store.set('spot', p && { token, lat: p.lat, lng: p.lng });
let live = null, map = null;
function stopLive() { if (live) { navigator.geolocation.clearWatch(live.id); live = null; } }
// পাতা খোলা থাকা পর্যন্ত নতুন জায়গা পাঠায়, ১৫ সেকেন্ডে একবারের বেশি না
function startLive(token) {
  stopLive();
  const me = live = { token, sent: Date.now() };
  me.id = navigator.geolocation.watchPosition(p => {
    if (live !== me || Date.now() - me.sent < 15000) return;
    me.sent = Date.now();
    api(`orders/${token}/location`, point(p)).catch(e => { if (e.status === 409 || e.status === 404) stopLive(); });
  }, () => {}, GPS);
}

const radio = (name, value, label, extra, checked, onpick) => h('label', { class: 'pick' },
  h('input', { type: 'radio', name, value, checked, onchange: onpick }), h('span', {}, label, extra && h('small', {}, extra)));

function fordo() {
  if (!count()) return [h('div', { class: 'empty' }, h('p', {}, 'ব্যাগ এখনো খালি।'), h('a', { class: 'btn', href: '#' }, 'জিনিস বাছুন'))];
  const remember = () => store.set('form', form);
  const input = (k, props) => h('input', { value: form[k] || '', required: true, ...props, oninput: e => { form[k] = e.target.value; remember(); } });
  if (!slot()) form.slot = S.slots.find(s => s.slot !== 'urgent')?.id;
  if (!zone()) form.zone = null;
  const pays = ['cod', 'bkash', 'nagad'].filter(p => p === 'cod' || S.rules[p]);
  if (!pays.includes(form.pay)) form.pay = 'cod';

  const paper = h('section', { class: 'paper' }), sum = h('dl', { class: 'sum' }), paraBox = h('div', { class: 'picks' }), payBox = h('div'), payerBox = h('div');
  const submit = h('button', { type: 'submit', class: 'btn big' });
  let gone = null; // শেষ যেটা বাদ গেছে, ভুলে চাপলে ফেরানোর জন্য
  const cut = (name, label, drop) => h('button', { type: 'button', class: 'cut', 'aria-label': `${name} বাদ দিন`, onclick: () => { gone = { name, back: drop() }; saveCart(); drawPaper(); } }, label);
  const drawPaper = () => {
    if (!count() && !gone) return route();
    const write = h('input', { placeholder: 'আর যা লাগবে লিখুন', maxlength: 100, 'aria-label': 'লিস্টে নেই এমন জিনিস লিখুন' });
    const add = () => { if (addExtra(write.value)) { drawPaper(); paper.querySelector('.write input').focus(); } };
    write.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    paper.replaceChildren(h('h1', {}, 'আপনার ব্যাগ'), h('ul', {},
      rows().map(p => h('li', { class: 'has' }, h('span', { class: tone(p.cat) }, pic(p)), h('span', { class: 'n' }, p.name, h('small', {}, `${taka(p.price)} / ${p.unit}`)),
        cut(p.name, 'বাদ দিন', () => { delete cart.items[p.id]; return () => { cart.items[p.id] = p.qty; }; }), stepper(p, drawPaper), h('b', { class: 'p' }, taka(Math.round(p.price * p.qty))))),
      cart.extra.map((t, i) => h('li', { class: 'own' }, h('span', { class: 'n' }, t, h('small', {}, 'দাম জানাব')), cut(t, 'বাদ দিন', () => { cart.extra.splice(i, 1); return () => { cart.extra.splice(i, 0, t); }; }))),
      gone && h('li', { class: 'undo', role: 'status' }, h('span', { class: 'n' }, `${gone.name} বাদ গেছে`), h('button', { type: 'button', class: 'link', onclick: () => { gone.back(); gone = null; saveCart(); drawPaper(); } }, 'ফিরিয়ে আনুন')),
      h('li', { class: 'write' }, write, h('button', { type: 'button', class: 'link', onclick: add }, 'লিখুন'))));
    drawSum();
  };
  const payAsk = h('span'); // টাকার অঙ্কটা মোটের সাথে সাথেই বদলায়
  const drawSum = () => {
    const q = bill(), z = zone();
    const row = (a, b, c) => [h('dt', { class: c }, a), h('dd', { class: c }, b)];
    sum.replaceChildren(...row('জিনিসের দাম', taka(q.subtotal)),
      ...row(q.gifted ? 'ডেলিভারি (আপনার উপহার)' : 'ডেলিভারি', q.gifted ? 'ফ্রি' : !z ? 'গ্রাম বাছুন' : q.free ? 'ফ্রি' : taka(q.delivery)),
      ...(q.heavy ? row(`ভারী মাল (${bn(q.weight)} কেজি)`, taka(q.heavy)) : []),
      ...row('মোট', taka(q.total), 'grand'));
    if (q.unpriced) sum.append(h('p', {}, 'লিখে দেওয়া জিনিসের দাম এর সাথে যোগ হবে। কেনার আগে ফোনে জানাব।'));
    submit.textContent = !S.rules.open ? 'দোকান এখন বন্ধ' : q.belowMin ? `কমপক্ষে ${taka(S.rules.minOrder)} টাকার বাজার লাগবে` : `অর্ডার দিন, ${taka(q.total)}`;
    submit.disabled = !S.rules.open || q.belowMin;
    payAsk.textContent = z ? `${taka(q.total)} টাকা এই নম্বরে Send Money করুন: ` : 'আগে উপরে গ্রাম ও পাড়া বাছুন, তারপর মোট টাকা এই নম্বরে Send Money করুন: ';
  };
  const drawParas = v => {
    const zs = S.zones.filter(z => z.village === v);
    if (zs.length === 1) form.zone = zs[0].id;
    paraBox.replaceChildren(...zs.map(z => radio('zone', z.id, z.para, `ডেলিভারি ${taka(z.charge)}`, z.id === form.zone, () => { form.zone = z.id; remember(); drawSum(); })));
    remember(); drawSum();
  };
  const drawPay = () => payBox.replaceChildren(...(form.pay === 'cod' ? [] : [
    h('p', { class: 'hint' }, payAsk, h('b', {}, `${PAY[form.pay]} `), h('b', {}, S.rules[form.pay]), '। PIN কাউকে দেবেন না, আমরাও কখনো চাই না।'),
    field('TrxID (টাকা পাঠানোর মেসেজে আছে)', input('trx', { maxlength: 14, autocapitalize: 'characters', autocomplete: 'off' }))]));
  const locBox = h('div', { class: 'locbox' });
  const takeLoc = act(async () => {
    const say = t => { const x = locBox.querySelector('.locbtn small, .hint, .notice'); if (x) x.textContent = t; };
    say('GPS খুঁজছি, কয়েক সেকেন্ড ফোনটা স্থির রাখুন');
    try { loc = await whereAmI({ onfix: p => say(`${accText(p.acc)}, আরও নিখুঁত করছি`) }); } finally { drawLoc(); }
    if (form.payer) { loc = null; return drawLoc(); }
    // লোকেশন থেকে গ্রাম, পাড়া আর চার্জ নিজে থেকে বসে
    const z = S.zones.find(z => z.id === zoneAt(loc));
    form.zone = z?.id ?? null; vill.value = z?.village || ''; drawParas(z?.village); drawLoc();
  });
  const found = () => S.zones.find(z => z.id === zoneAt(loc));
  const drawLoc = () => locBox.replaceChildren(...(form.payer ? [h('p', { class: 'hint' }, 'আপনার নিজের লোকেশন লাগবে না। এখানে গ্রাম আর ঠিকানা দিন। অর্ডারের পর একটা লিংক পাবেন, সেটা বাড়িতে পাঠালে বাড়ির লোক এক চাপে লোকেশন দিয়ে দেবে।')] : [
    ...(loc ? [h('b', { class: 'loctitle' }, 'আপনি এখানে আছেন'), landmark(loc, bn) && h('p', { class: 'spotname' }, landmark(loc, bn)),
      found() ? h('p', { class: 'got' }, h('b', {}, `${found().village}, ${found().para}`), h('span', {}, `ডেলিভারি চার্জ ${taka(found().charge)}, নিজে থেকে বসে গেছে`))
        : h('p', { class: 'notice' }, loc.acc > 500 ? 'লোকেশন খুব ঢিলা, তাই গ্রাম ধরা গেল না। আবার নিন, নাহলে নিচে গ্রাম বাছুন।' : 'এই জায়গা কোন গ্রামে পড়ে বোঝা গেল না, বা আমাদের এলাকার বাইরে। নিচে গ্রাম বাছুন, না পেলে ফোন করুন।'),
      pinMap(loc), h('p', { class: 'hint' }, loc.acc > 100 ? `পিন ${accText(loc.acc)}। বাড়ি থেকে দূরে দেখালে ফোনের Location চালু করে উঠানে গিয়ে "আবার নিন" চাপুন।` : `পিন ${accText(loc.acc)}। দোকান আর ডেলিভারির লোক এই জায়গাটাই দেখবে।`),
      h('div', { class: 'quick' }, h('button', { type: 'button', onclick: takeLoc }, 'আবার নিন'), h('button', { type: 'button', onclick: () => { loc = null; drawLoc(); } }, 'বাদ দিন'))]
      : [h('button', { type: 'button', class: 'locbtn', onclick: takeLoc }, icon('pin'), h('span', {}, h('b', {}, 'আমি এখন যেখানে আছি, সেই লোকেশন দিন'), h('small', { 'aria-live': 'polite' }, 'চাপুন, তারপর "Allow" দিন। গ্রাম আর ডেলিভারি চার্জ নিজে থেকে বসে যাবে')))])]));
  const drawPayer = () => payerBox.replaceChildren(...(form.payer ? [
    field('আপনার নাম', input('payerName', { maxlength: 60 })),
    field('আপনার WhatsApp নম্বর, দেশের কোডসহ', input('payerPhone', { type: 'tel', placeholder: '+966...', maxlength: 20 }))] : []));
  const villages = [...new Set(S.zones.map(z => z.village))];
  const vill = h('select', { required: true, onchange: e => { form.zone = null; drawParas(e.target.value); } }, h('option', { value: '' }, 'গ্রাম বাছুন'), villages.map(v => h('option', { value: v, selected: zone()?.village === v }, v)));
  const f = h('form', { onsubmit: act(async () => {
    if (!zone()) throw new Error('গ্রাম ও পাড়া বাছুন');
    const items = rows().map(p => ({ id: p.id, qty: p.qty })), extra = [...cart.extra];
    let r;
    try {
      r = await api('orders', { name: form.name, phone: form.phone, address: form.address, note: form.note || '', zone: form.zone, slot: form.slot, pay: form.pay, trx: form.trx,
        payer: form.payer ? { name: form.payerName, phone: form.payerPhone } : null, items, extra, loc, gift: bill().gifted ? loyal.token : null, total: bill().total });
    } catch (e) {
      if (e.reload) { S = await api('shop'); route(); }
      throw e;
    }
    store.set('last', { items: items.map(i => [i.id, i.qty]), extra });
    store.set('mine', [{ token: r.token, id: r.id, ...(form.payer && { home: normPhone(form.phone), by: form.payerName }) }, ...store.get('mine', [])].slice(0, 10));
    cart = { items: {}, extra: [] }; saveCart(); delete form.trx; remember();
    if (loc) keepHome(r.token, loc);
    loc = null; await placed(r.id);
    location.hash = 't=' + r.token;
  }) },
    paper,
    h('fieldset', {}, h('legend', {}, 'কোথা থেকে অর্ডার দিচ্ছেন'),
      h('div', { class: 'picks' }, [[false, 'বাড়ি থেকেই', 'নিজের বাড়ির জন্য'], [true, 'বিদেশ বা দূর থেকে', 'দেশের বাড়ির জন্য']].map(([v, a, b]) => radio('from', v, a, b, !!form.payer === v, () => { form.payer = v; loc = null; remember(); show(fordo()); }))),
      payerBox),
    h('fieldset', {}, h('legend', {}, form.payer ? 'দেশের কোন বাড়িতে যাবে' : 'কোথায় যাবে'),
      locBox,
      field('গ্রাম', vill),
      paraBox,
      field('বাড়ির ঠিকানা', input('address', { placeholder: 'যেমন মাস্টার বাড়ি, মসজিদের পাশে', maxlength: 200 })),
      field(form.payer ? 'বাড়িতে যিনি জিনিস নেবেন, তার নাম' : 'নাম', input('name', { maxlength: 60, autocomplete: form.payer ? 'off' : 'name' })),
      field(form.payer ? 'বাড়ির মোবাইল নম্বর' : 'মোবাইল নম্বর', input('phone', { type: 'tel', placeholder: '০১...', maxlength: 18, autocomplete: form.payer ? 'off' : 'tel', onchange: () => getLoyal().then(drawSum) }), form.payer ? 'বাড়ির লোকেশন চাওয়ার লিংক এই নম্বরে পাঠাবেন, ডেলিভারির লোকও এখানে ফোন করবে' : 'প্রথম অর্ডারে এই নম্বরে ফোন করে নিশ্চিত করব')),
    h('fieldset', {}, h('legend', {}, 'কখন লাগবে'), h('div', { class: 'picks' }, S.slots.map(s => radio('slot', s.id,
      s.slot === 'urgent' ? 'জরুরি, এখনই' : `${s.day ? 'কাল' : 'আজ'} ${SLOT[s.slot]}`, s.slot === 'urgent' ? 'চার্জ বেশি লাগবে' : `${clock(s.time)} রাউন্ড`, s.id === form.slot, () => { form.slot = s.id; remember(); drawSum(); drawPay(); })))),
    h('fieldset', {}, h('legend', {}, 'টাকা'),
      pays.length > 1 ? h('div', { class: 'picks' }, pays.map(p => radio('pay', p, PAY[p], null, p === form.pay, () => { form.pay = p; remember(); drawPay(); }))) : h('p', { class: 'hint' }, 'জিনিস হাতে পেয়ে টাকা দেবেন।'),
      payBox,
      field('কিছু বলার থাকলে', h('input', { value: form.note || '', maxlength: 300, oninput: e => { form.note = e.target.value; remember(); } }))),
    sum, submit);
  getLoyal().then(drawSum); // নম্বর বদলালে উপহারও সেই নম্বরের
  drawPaper(); drawPay(); drawPayer(); drawLoc(); if (zone()) drawParas(zone().village);
  return [h('a', { class: 'back', href: '#' }, 'আরও জিনিস বাছুন'), f];
}

// অর্ডার হয়ে গেলে সবুজ পর্দা
async function placed(id) {
  const el = h('div', { class: 'placed', role: 'status' }, tick(), h('b', {}, 'অর্ডার হয়ে গেছে!'), h('p', {}, `অর্ডার নম্বর ${bn(id)}। একটু পরে ফোন করে নিশ্চিত করব।`), h('div', { class: 'road' }, scooter()));
  document.body.append(el);
  await new Promise(r => setTimeout(r, calm ? 900 : 2300));
  setTimeout(() => el.animate([{ opacity: 1 }, { opacity: 0 }], 300).finished.finally(() => el.remove()), 250);
}
async function ordersView() {
  const mine = store.get('mine', []);
  if (!mine.length) return [h('h1', {}, 'আমার অর্ডার'), h('div', { class: 'empty' }, h('p', {}, 'এই ফোন থেকে এখনো কোনো অর্ডার দেননি।'), h('a', { class: 'btn', href: '#' }, 'জিনিস বাছুন'))];
  const got = await Promise.all(mine.map(m => api('orders/' + m.token).then(o => ({ ...o, token: m.token }), e => { if (e.status === 404) return null; throw e; })));
  return [h('h1', {}, 'আমার অর্ডার'), h('ul', { class: 'mine' }, got.filter(Boolean).map(o => h('li', {}, h('a', { href: '#t=' + o.token },
    h('span', {}, h('b', {}, `অর্ডার ${bn(o.id)}`), h('small', {}, `${dateText(o.slot_date)}, ${bn(o.items.length)} পদ`)), h('span', {}, h('b', {}, taka(o.total)), h('small', { class: 'st ' + o.status }, STATUS[o.status]), o.status === 'delivered' && (o.review ? stars(o.review.stars) : h('small', { class: 'st' }, 'তারা দিন ★')))))))];
}
function meView() {
  const f = { name: h('input', { value: form.name || '', maxlength: 60, required: true, autocomplete: 'name' }), phone: h('input', { type: 'tel', value: form.phone || '', maxlength: 18, required: true, autocomplete: 'tel' }), address: h('input', { value: form.address || '', maxlength: 200, placeholder: 'যেমন মাস্টার বাড়ি, মসজিদের পাশে' }) };
  return [h('h1', {}, first() ? `আসসালামু আলাইকুম, ${first()}` : 'আমার তথ্য'),
    h('form', { onsubmit: act(async () => {
      const phone = normPhone(f.phone.value);
      if (!phone) throw new Error('মোবাইল নম্বর ১১ সংখ্যার হতে হবে, যেমন ০১৭...');
      Object.assign(form, { name: f.name.value.trim(), phone, address: f.address.value.trim() }); store.set('form', form); route(); toast('সেভ হয়েছে');
    }) }, field('নাম', f.name), field('মোবাইল নম্বর', f.phone), field('বাড়ির ঠিকানা', f.address), h('button', { type: 'submit', class: 'btn big' }, 'সেভ করুন')),
    h('div', { class: 'quick help' }, h('a', { href: 'tel:' + S.rules.phone }, 'দোকানে কল করুন'), h('a', { href: wa(S.rules.phone), rel: 'noopener' }, 'WhatsApp করুন')),
    appCard(true),
    h('button', { type: 'button', class: 'link', onclick: () => {
      if (!confirm('এই ফোন থেকে আপনার নাম, নম্বর, ঠিকানা আর অর্ডারের লিস্ট মুছে যাবে। মুছবেন?')) return;
      ['form', 'mine', 'last', 'cart', 'seen', 'spot'].forEach(k => store.set(k, null)); location.hash = ''; location.reload();
    } }, 'লগআউট করুন, এই ফোন থেকে সব মুছুন')];
}

const STEPS = [['new', 'অর্ডার পেয়েছি'], ['confirmed', 'নিশ্চিত হয়েছে, বাজার হচ্ছে'], ['out', 'রাস্তায় আছে'], ['delivered', 'পৌঁছে গেছে']];
let poll;
async function trackView(token) {
  const o = await api('orders/' + token), at = STEPS.findIndex(s => s[0] === o.status);
  clearInterval(poll);
  if (at >= 0 && at < 3) poll = setInterval(() => { if (!document.hidden && location.hash === '#t=' + token) trackView(token).then(v => show(v)).catch(() => {}); }, o.status === 'out' ? 10000 : 30000);
  if (at < 0 || at > 2) stopLive();
  const on = live?.token === token, going = at >= 0 && at < 3, sent = o.from && store.get('mine', []).find(m => m.token === token && m.home), sendLoc = act(async () => {
    if (on) { stopLive(); await api(`orders/${token}/location`, { stop: true }); keepHome(token, null); toast('লোকেশন বন্ধ, মুছেও দিয়েছি'); }
    else { const p = await whereAmI(); await api(`orders/${token}/location`, p); keepHome(token, p); startLive(token); toast('লোকেশন পাঠানো হয়েছে'); }
    show(await trackView(token));
  });
  if (o.spot) {
    if (map?.token !== token) map = { token, ...liveMap() };
    const mine = store.get('spot', null);
    map.update(o.spot, mine?.token === token ? mine : null);
  }
  // বিদেশ থেকে যিনি দিয়েছেন তিনি পাঠানোর বোতাম দেখেন, লিংক খুলে বাড়ির লোক দেখেন লোকেশন দেওয়ার বোতাম
  const ask = sent && askHome(sent.by, `${location.origin}/#t=${token}`, sent.home);
  const locBtn = going && !sent && h('div', { class: 'locbox' }, h('button', { type: 'button', class: 'locbtn' + (on ? ' on' : ''), onclick: sendLoc }, icon('pin'),
    h('span', {}, h('b', {}, on ? 'লাইভ লোকেশন চলছে' : 'বাড়ির লাইভ লোকেশন দিন'), h('small', {}, on ? 'পাতাটা খোলা রাখুন। বন্ধ করতে চাপুন' : o.loc_at ? `আগে দেওয়া আছে (${ago(o.loc_at)})। নতুন করে দিতে চাপুন` : 'যে বাড়িতে জিনিস যাবে সেখান থেকে চাপুন'))));
  return [
    going && sent && h('section', { class: 'askhome' + (o.loc_at ? ' ok' : '') }, h('h2', {}, o.loc_at ? 'বাড়ির লোকেশন এসে গেছে' : 'এখন বাড়ির লোকেশন চেয়ে নিন'),
      h('p', {}, o.loc_at ? `${ago(o.loc_at)} এসেছে। আপনার আর কিছু করতে হবে না।` : 'বাড়ির লোককে লিংকটা পাঠান। তিনি বাড়িতে বসে লিংক খুলে একটা বোতাম চাপলেই ডেলিভারির লোক বাড়ি চিনে যাবে।'),
      !o.loc_at && [h('a', { class: 'btn big', href: ask.wa, target: '_blank', rel: 'noopener' }, 'WhatsApp এ বাড়িতে পাঠান'), h('a', { class: 'btn plain big', href: ask.sms }, 'SMS এ পাঠান'),
        h('p', { class: 'hint' }, 'imo বা Messenger এ পাঠাতে নিচের "লিংক বাড়ির লোককে পাঠান" চাপুন। বাড়িতে স্মার্টফোন না থাকলেও সমস্যা নেই, ডেলিভারির লোক ফোন করে চিনে নেবে।')]),
    going && o.from && !sent && !on && !o.loc_at && h('section', { class: 'askhome' }, h('h2', {}, `${o.from} আপনাদের বাড়ির জন্য বাজার পাঠাচ্ছেন`),
      h('p', {}, 'আপনি কি এখন বাড়িতে? তাহলে নিচের বোতামটা চাপুন, তারপর "Allow" বা "অনুমতি দিন" চাপুন।'), locBtn),
    h('h1', {}, `অর্ডার ${bn(o.id)}`), h('p', {}, `${o.name}, ${o.area}। ${dateText(o.slot_date)}, ${SLOT[o.slot]}।`),
    o.status === 'cancelled' ? h('p', { class: 'notice' }, 'এই অর্ডার বাতিল হয়েছে।') :
      h('ol', { class: 'steps' }, STEPS.map(([, t], i) => h('li', { class: i <= at ? 'done' : '', 'aria-current': i === at ? 'step' : null }, t))),
    o.status === 'delivered' && reviewBox(token, o.review),
    o.status === 'delivered' && loyalCard(),
    o.status === 'out' && h('section', { class: 'where' }, h('h2', {}, o.spot ? `${o.rider.name} আসছেন` : 'ডেলিভারির লোক রাস্তায়'),
      o.spot ? [h('p', {}, o.spot.km != null && h('b', {}, o.spot.km < 0.2 ? 'একদম কাছে এসে গেছেন। ' : `বাড়ি থেকে সোজা পথে প্রায় ${bn(o.spot.km)} কিমি দূরে। `), landmark(o.spot, bn) && `এখন ${landmark(o.spot, bn)}। `, `${ago(o.spot.at)} দেখা গেছে`), h('i', { class: 'mapspot' }),
        h('a', { class: 'back', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/search/?api=1&query=${o.spot.lat},${o.spot.lng}` }, 'Google Maps এ দেখুন')]
        : h('p', {}, 'এখন তাঁর লোকেশন পাওয়া যাচ্ছে না। পেলে এখানেই ম্যাপ চলে আসবে, দরকার হলে কল করুন।')),
    o.code && h('section', { class: 'code' }, h('p', {}, 'জিনিস হাতে পেয়ে এই কোড বলুন'), h('strong', {}, bn(o.code)), h('p', {}, 'জিনিস না পাওয়া পর্যন্ত কাউকে বলবেন না।')),
    o.rider && h('section', { class: 'courier' }, o.rider.photo && h('img', { src: `/api/orders/${token}/rider.jpg`, alt: `${o.rider.name} এর ছবি` }),
      h('div', {}, h('p', {}, 'ডেলিভারি দেবেন'), h('b', {}, o.rider.name)), h('a', { class: 'btn', href: 'tel:' + o.rider.phone }, 'কল করুন')),
    !(o.from && !on && !o.loc_at) && locBtn,
    h('section', { class: 'paper' }, h('h2', {}, 'যা যা যাচ্ছে'), h('ul', {}, o.items.map(i => h('li', { class: i.qty ? '' : 'gone' }, h('span', { class: 'n' }, i.name), h('span', {}, i.qty ? qtyText(i.qty, i.unit) : 'পাওয়া যায়নি'), h('b', { class: 'p' }, i.price == null ? 'দাম জানাব' : taka(Math.round(i.price * i.qty))))))),
    h('dl', { class: 'sum' }, h('dt', {}, 'জিনিসের দাম'), h('dd', {}, taka(o.subtotal)), h('dt', {}, 'ডেলিভারি'), h('dd', {}, o.delivery ? taka(o.delivery) : 'ফ্রি'),
      o.heavy > 0 && [h('dt', {}, 'ভারী মাল'), h('dd', {}, taka(o.heavy))], h('dt', { class: 'grand' }, 'মোট'), h('dd', { class: 'grand' }, taka(o.total)),
      h('p', {}, `${PAY[o.pay_method]}${o.pay_method === 'cod' ? '' : !o.paid ? ', টাকা মিলিয়ে দেখছি' : `, ${taka(o.paid)} পেয়েছি${o.paid < o.total ? `, বাকি ${taka(o.total - o.paid)} হাতে দেবেন` : o.paid > o.total ? `, ${taka(o.paid - o.total)} ফেরত পাবেন` : ''}`}`)),
    h('div', { class: 'quick' }, h('button', { type: 'button', onclick: act(async () => {
      if (navigator.share) await navigator.share({ title: 'কি লাগবে', url: location.href }).catch(() => {});
      else { await navigator.clipboard.writeText(location.href); toast('লিংক কপি হয়েছে'); }
    }) }, 'লিংক বাড়ির লোককে পাঠান'),
      o.status === 'new' && h('button', { type: 'button', onclick: act(async () => { if (confirm('অর্ডার বাতিল করবেন?')) { await api(`orders/${token}/cancel`, {}); show(await trackView(token)); } }) }, 'অর্ডার বাতিল')),
    h('a', { class: 'back', href: '#' }, 'বাজারে ফিরুন'),
  ];
}

// ম্যাপটা পাতা থেকে তুললে আবার পুরোটা নামে, তাই নিজে থেকে রিফ্রেশে ম্যাপ জায়গায় রেখে চারপাশ বদলাই
const around = (box, keep, list, i) => {
  [...box.childNodes].forEach(n => n !== keep && n.remove());
  keep.before(...list.slice(0, i)); keep.after(...list.slice(i + 1));
};
const show = kids => {
  const main = $('#main'), next = kids.flat().filter(Boolean), i = next.findIndex(n => n.querySelector?.('.mapspot')), old = map?.el.closest('.where');
  if (i >= 0 && old?.isConnected) {
    const inner = [...next[i].childNodes];
    around(old, map.el, inner, inner.findIndex(n => n.className === 'mapspot')); around(main, old, next, i);
  } else { if (i >= 0) next[i].querySelector('.mapspot').replaceWith(map.el); main.replaceChildren(...next); }
};
async function route() {
  clearInterval(poll); redraw = repack = refree = null; document.querySelector('dialog[open]')?.close();
  if (!location.hash.startsWith('#t=' + live?.token)) stopLive();
  const x = location.hash.slice(1);
  try {
    if (!S) S = await api('shop');
    $('#contact').replaceChildren(h('a', { class: 'call', href: 'tel:' + S.rules.phone }, 'কল করুন'));
    $('#foot').replaceChildren(h('b', {}, 'কি লাগবে'), h('p', {}, `ছনধরা বাজার। ফোন ও WhatsApp: ${bn(S.rules.phone)}`),
      h('p', {}, 'ছবিগুলো নমুনা, হাতে পাওয়া জিনিস দেখতে একটু আলাদা হতে পারে। ', h('a', { href: '/credits' }, 'ছবির সূত্র')),
      h('p', {}, h('a', { href: '/elaka' }, 'কোন কোন গ্রামে ডেলিভারি দিই')),
      h('p', {}, h('a', { href: 'https://www.facebook.com/1560281473831685', target: '_blank', rel: 'noopener' }, 'আমাদের ফেসবুক পেজ')));
    show(x.startsWith('t=') ? await trackView(x.slice(2)) : x === 'fordo' ? fordo() : x === 'orders' ? await ordersView() : x === 'me' ? meView() : x === 'reviews' ? await reviewsView() : home(x.startsWith('k=') ? decodeURIComponent(x.slice(2)) : ''));
  } catch (e) {
    show([h('div', { class: 'empty' }, h('p', {}, e.message), h('button', { class: 'btn', onclick: route }, 'আবার চেষ্টা করুন'), h('a', { class: 'back', href: '#' }, 'বাজারে ফিরুন'))]);
  }
  if (S) drawBar();
}
addEventListener('hashchange', () => { find = ''; route(); scrollTo(0, 0); });
const ready = route();
// লিংক ধরে সোজা কোনো পাতায় এলে, বা একবার দেখে ফেললে, আর দেখায় না
if (!location.hash && !sessionStorage.getItem('kl-in')) {
  sessionStorage.setItem('kl-in', '1');
  const profile = form.name ? { name: first() } : store.get('seen') ? {} : null;
  intro({ profile, ready, save: p => { store.set('seen', 1); if (p) { Object.assign(form, p); store.set('form', form); route(); } } });
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
