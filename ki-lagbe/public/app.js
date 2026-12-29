import { h, $, bn, taka, qtyText, dateText, clock, SLOT, PAY, api, toast, act, field, store, pic } from './common.js';
import { quote } from './logic.js';

let S, cat = 'সব', find = '';
let cart = store.get('cart', { items: {}, extra: [] });
let form = store.get('form', {});
const saveCart = () => { store.set('cart', cart); drawBar(); };
const rows = () => S.products.filter(p => cart.items[p.id]).map(p => ({ ...p, qty: cart.items[p.id] }));
const count = () => rows().length + cart.extra.length;
const zone = () => S.zones.find(z => z.id === form.zone);
const slot = () => S.slots.find(s => s.id === form.slot);
const bill = () => quote([...rows(), ...cart.extra.map(() => ({ price: null, qty: 1 }))], zone() || { charge: 0, urgent: 0 }, slot()?.slot === 'urgent', S.rules);
const wa = p => 'https://wa.me/88' + p;

function setQty(p, q) {
  q = Math.round(q / p.step) * p.step;
  q = Math.round(q * 1000) / 1000;
  if (q > 0) cart.items[p.id] = Math.min(q, 200); else delete cart.items[p.id];
  saveCart();
}
function stepper(p, after) {
  const box = h('div', { class: 'step' });
  const draw = focus => {
    const q = cart.items[p.id] || 0;
    const go = d => () => { setQty(p, q + d * p.step); draw(d); after?.(); };
    box.replaceChildren(...(q ? [
      h('button', { type: 'button', 'aria-label': `${p.name} কমান`, onclick: go(-1) }, '−'),
      h('b', {}, qtyText(q, p.unit)),
      h('button', { type: 'button', 'aria-label': `${p.name} বাড়ান`, onclick: go(1) }, '+'),
    ] : [h('button', { type: 'button', class: 'add', 'aria-label': `${p.name} ব্যাগে নিন`, onclick: go(1) }, 'ব্যাগে নিন')]));
    if (focus) box.querySelector(focus > 0 ? 'button:last-child' : 'button').focus({ preventScroll: true });
  };
  draw();
  return box;
}

function addExtra(t) {
  t = t.trim().slice(0, 100);
  if (!t) return false;
  if (cart.extra.length >= 20) { toast('আর লেখা যাবে না, বাকিটা ফোনে বলুন', true); return false; }
  cart.extra.push(t); saveCart(); toast(`ব্যাগে লেখা হলো: ${t}`);
  return true;
}

function drawBar() {
  const n = count();
  $('#bar').replaceChildren(...(n && !location.hash ? [h('a', { class: 'openlist', href: '#fordo' },
    h('span', {}, `ব্যাগে ${bn(n)} পদ, ${taka(bill().subtotal)}`), h('b', {}, 'ব্যাগ দেখুন'))] : []));
}

function home() {
  const list = h('div', { class: 'goods' });
  const cats = ['সব', ...new Set(S.products.map(p => p.cat))];
  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'বিভাগ' });
  // বিভাগের বোতামে সেই বিভাগের একটা ছবি
  const FACE = { 'সবজি': 6, 'মাছ-মাংস': 16, 'মুদি': 19, 'ঘরের জিনিস': 29, 'ফল': 33 };
  const face = c => { const own = S.products.filter(p => p.cat === c), p = own.find(p => p.id === FACE[c]) || own[0]; return p && pic(p); };
  const draw = () => {
    tabs.replaceChildren(...cats.map(c => h('button', { type: 'button', 'aria-pressed': String(c === cat), onclick: () => { cat = c; if (find) { find = ''; box.value = ''; } draw(); } }, face(c), c)));
    const q = find.trim().toLowerCase();
    const show = S.products.filter(p => q ? p.name.toLowerCase().includes(q) : cat === 'সব' || p.cat === cat);
    const card = p => h('article', {}, h('div', { class: 'pic' }, pic(p)), h('h3', {}, p.name),
      h('p', { class: 'price' }, h('b', {}, taka(p.price)), ` / ${p.unit}`), stepper(p));
    list.replaceChildren(...(q || cat !== 'সব' ? show.map(card) : cats.slice(1).flatMap(c => [h('h2', {}, c), ...show.filter(p => p.cat === c).map(card)])),
      ...(q ? [h('button', { type: 'button', class: 'writein', onclick: () => { if (addExtra(find)) { find = ''; box.value = ''; draw(); } } }, h('b', {}, `“${find.trim()}”`), show.length ? ' অন্য রকম লাগলে এখানে চাপুন, ব্যাগে লিখে দিচ্ছি' : ' লিস্টে নেই। চাপুন, ব্যাগে লিখে দিচ্ছি')] : []));
  };
  const box = h('input', { id: 'find', type: 'search', placeholder: 'যেমন আলু, ডিম, সাবান', value: find, maxlength: 100, autocomplete: 'off', oninput: e => { find = e.target.value; draw(); } });
  draw();
  const last = store.get('last'), mine = store.get('mine', []);
  return [
    !S.rules.open && h('p', { class: 'notice' }, h('b', {}, 'দোকান এখন বন্ধ। '), 'দাম দেখে রাখতে পারেন, অর্ডার নেওয়া শুরু হলে এখান থেকেই দিতে পারবেন।'),
    S.rules.notice && h('p', { class: 'notice' }, S.rules.notice),
    h('section', { class: 'hero' }, h('img', { src: '/photos/hero.webp', alt: '', width: 1000, height: 574, fetchpriority: 'high' }),
      h('div', { class: 'ask' }, h('label', { for: 'find' }, 'আজ কি লাগবে?'), h('p', {}, 'তাজা বাজার আর ঘরের জিনিস, ছনধরা বাজার থেকে আপনার দরজায়।'), box)),
    h('ul', { class: 'facts' },
      h('li', {}, h('b', {}, `ডেলিভারি ${taka(Math.min(...S.zones.map(z => z.charge)))} থেকে`), S.rules.freeOver ? `${taka(S.rules.freeOver)} টাকার বাজারে ফ্রি` : 'গ্রাম অনুযায়ী'),
      h('li', {}, h('b', {}, 'হাতে পেয়ে টাকা'), 'আগে দেখে নিন'),
      h('li', {}, h('b', {}, 'দিনে দুইবার'), `সকাল ${clock(S.rules.amTime)}, বিকাল ${clock(S.rules.pmTime)}`)),
    (last || mine.length > 0) && h('div', { class: 'quick' },
      last && h('button', { type: 'button', onclick: () => {
        const ok = last.items.filter(([id]) => S.products.some(p => p.id === id));
        cart = { items: Object.fromEntries(ok), extra: [...last.extra] }; saveCart(); location.hash = 'fordo';
        if (ok.length < last.items.length) toast('কিছু জিনিস এখন নেই, বাকিগুলো ব্যাগে তুলেছি');
      } }, 'আগের বাজার আবার দিন'),
      mine.length > 0 && h('a', { href: '#t=' + mine[0].token }, `অর্ডার ${bn(mine[0].id)} কোথায়?`)),
    tabs, list,
  ];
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
  const drawPaper = () => {
    if (!count()) return route();
    const write = h('input', { placeholder: 'আর যা লাগবে লিখুন', maxlength: 100, 'aria-label': 'লিস্টে নেই এমন জিনিস লিখুন' });
    const add = () => { if (addExtra(write.value)) { drawPaper(); paper.querySelector('.write input').focus(); } };
    write.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    paper.replaceChildren(h('h1', {}, 'আপনার ব্যাগ'), h('ul', {},
      rows().map(p => h('li', {}, h('span', { class: 'pic' }, pic(p)), h('span', { class: 'n' }, p.name, h('small', {}, `${taka(p.price)} / ${p.unit}`)), stepper(p, drawPaper), h('b', { class: 'p' }, taka(Math.round(p.price * p.qty))))),
      cart.extra.map((t, i) => h('li', { class: 'own' }, h('span', { class: 'n' }, t), h('button', { type: 'button', class: 'link', onclick: () => { cart.extra.splice(i, 1); saveCart(); drawPaper(); } }, 'কাটুন'), h('small', { class: 'p' }, 'দাম জানাব'))),
      h('li', { class: 'write' }, write, h('button', { type: 'button', class: 'link', onclick: add }, 'লিখুন'))));
    drawSum();
  };
  const drawSum = () => {
    const q = bill(), z = zone();
    const row = (a, b, c) => [h('dt', { class: c }, a), h('dd', { class: c }, b)];
    sum.replaceChildren(...row('জিনিসের দাম', taka(q.subtotal)),
      ...row('ডেলিভারি', !z ? 'গ্রাম বাছুন' : q.free ? 'ফ্রি' : taka(q.delivery)),
      ...(q.heavy ? row(`ভারী মাল (${bn(q.weight)} কেজি)`, taka(q.heavy)) : []),
      ...row('মোট', taka(q.total), 'grand'));
    if (q.unpriced) sum.append(h('p', {}, 'লিখে দেওয়া জিনিসের দাম এর সাথে যোগ হবে। কেনার আগে ফোনে জানাব।'));
    submit.textContent = !S.rules.open ? 'দোকান এখন বন্ধ' : q.belowMin ? `কমপক্ষে ${taka(S.rules.minOrder)} টাকার বাজার লাগবে` : `অর্ডার দিন, ${taka(q.total)}`;
    submit.disabled = !S.rules.open || q.belowMin;
  };
  const drawParas = v => {
    const zs = S.zones.filter(z => z.village === v);
    if (zs.length === 1) form.zone = zs[0].id;
    paraBox.replaceChildren(...zs.map(z => radio('zone', z.id, z.para, `ডেলিভারি ${taka(z.charge)}`, z.id === form.zone, () => { form.zone = z.id; remember(); drawSum(); })));
    remember(); drawSum();
  };
  const drawPay = () => payBox.replaceChildren(...(form.pay === 'cod' ? [] : [
    h('p', { class: 'hint' }, `${taka(bill().total)} টাকা এই ${PAY[form.pay]} নম্বরে Send Money করুন: `, h('b', {}, S.rules[form.pay]), '। PIN কাউকে দেবেন না, আমরাও কখনো চাই না।'),
    field('TrxID (টাকা পাঠানোর মেসেজে আছে)', input('trx', { maxlength: 14, autocapitalize: 'characters', autocomplete: 'off' }))]));
  const drawPayer = () => payerBox.replaceChildren(...(form.payer ? [
    field('যিনি টাকা দেবেন তার নাম', input('payerName', { maxlength: 60 })),
    field('তার WhatsApp নম্বর, দেশের কোডসহ', input('payerPhone', { type: 'tel', placeholder: '+966...', maxlength: 20 }))] : []));
  const villages = [...new Set(S.zones.map(z => z.village))];
  const f = h('form', { onsubmit: act(async () => {
    if (!zone()) throw new Error('গ্রাম ও পাড়া বাছুন');
    const items = rows().map(p => ({ id: p.id, qty: p.qty })), extra = [...cart.extra];
    let r;
    try {
      r = await api('orders', { name: form.name, phone: form.phone, address: form.address, note: form.note || '', zone: form.zone, slot: form.slot, pay: form.pay, trx: form.trx,
        payer: form.payer ? { name: form.payerName, phone: form.payerPhone } : null, items, extra, total: bill().total });
    } catch (e) {
      if (e.reload) { S = await api('shop'); route(); }
      throw e;
    }
    store.set('last', { items: items.map(i => [i.id, i.qty]), extra });
    store.set('mine', [{ token: r.token, id: r.id }, ...store.get('mine', [])].slice(0, 10));
    cart = { items: {}, extra: [] }; saveCart(); delete form.trx; remember();
    location.hash = 't=' + r.token;
  }) },
    paper,
    h('fieldset', {}, h('legend', {}, 'কোথায় যাবে'),
      field('গ্রাম', h('select', { required: true, onchange: e => { form.zone = null; drawParas(e.target.value); } }, h('option', { value: '' }, 'গ্রাম বাছুন'), villages.map(v => h('option', { value: v, selected: zone()?.village === v }, v)))),
      paraBox,
      field('বাড়ির ঠিকানা', input('address', { placeholder: 'যেমন মাস্টার বাড়ি, মসজিদের পাশে', maxlength: 200 })),
      field('নাম', input('name', { maxlength: 60, autocomplete: 'name' })),
      field('মোবাইল নম্বর', input('phone', { type: 'tel', placeholder: '০১...', maxlength: 18, autocomplete: 'tel' }), 'প্রথম অর্ডারে এই নম্বরে ফোন করে নিশ্চিত করব')),
    h('fieldset', {}, h('legend', {}, 'কখন লাগবে'), h('div', { class: 'picks' }, S.slots.map(s => radio('slot', s.id,
      s.slot === 'urgent' ? 'জরুরি, এখনই' : `${s.day ? 'কাল' : 'আজ'} ${SLOT[s.slot]}`, s.slot === 'urgent' ? 'চার্জ বেশি লাগবে' : `${clock(s.time)} রাউন্ড`, s.id === form.slot, () => { form.slot = s.id; remember(); drawSum(); drawPay(); })))),
    h('fieldset', {}, h('legend', {}, 'টাকা'),
      pays.length > 1 ? h('div', { class: 'picks' }, pays.map(p => radio('pay', p, PAY[p], null, p === form.pay, () => { form.pay = p; remember(); drawPay(); }))) : h('p', { class: 'hint' }, 'জিনিস হাতে পেয়ে টাকা দেবেন।'),
      payBox,
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!form.payer, onchange: e => { form.payer = e.target.checked; remember(); drawPayer(); } }), 'বিদেশ বা দূর থেকে বাড়ির জন্য দিচ্ছি'), payerBox,
      field('কিছু বলার থাকলে', h('input', { value: form.note || '', maxlength: 300, oninput: e => { form.note = e.target.value; remember(); } }))),
    sum, submit);
  drawPaper(); drawPay(); drawPayer(); if (zone()) drawParas(zone().village);
  return [h('a', { class: 'back', href: '#' }, 'আরও জিনিস বাছুন'), f];
}

const STEPS = [['new', 'অর্ডার পেয়েছি'], ['confirmed', 'নিশ্চিত হয়েছে, বাজার হচ্ছে'], ['out', 'রাস্তায় আছে'], ['delivered', 'পৌঁছে গেছে']];
let poll;
async function trackView(token) {
  const o = await api('orders/' + token), at = STEPS.findIndex(s => s[0] === o.status);
  clearInterval(poll);
  if (at >= 0 && at < 3) poll = setInterval(() => { if (!document.hidden && location.hash === '#t=' + token) trackView(token).then(v => show(v)).catch(() => {}); }, 30000);
  return [
    h('h1', {}, `অর্ডার ${bn(o.id)}`), h('p', {}, `${o.name}, ${o.area}। ${dateText(o.slot_date)}, ${SLOT[o.slot]}।`),
    o.status === 'cancelled' ? h('p', { class: 'notice' }, 'এই অর্ডার বাতিল হয়েছে।') :
      h('ol', { class: 'steps' }, STEPS.map(([, t], i) => h('li', { class: i <= at ? 'done' : '', 'aria-current': i === at ? 'step' : null }, t))),
    o.code && h('section', { class: 'code' }, h('p', {}, 'জিনিস হাতে পেয়ে এই কোড বলুন'), h('strong', {}, bn(o.code)), h('p', {}, 'জিনিস না পাওয়া পর্যন্ত কাউকে বলবেন না।')),
    o.rider && h('section', { class: 'courier' }, o.rider.photo && h('img', { src: `/api/orders/${token}/rider.jpg`, alt: `${o.rider.name} এর ছবি` }),
      h('div', {}, h('p', {}, 'ডেলিভারি দেবেন'), h('b', {}, o.rider.name)), h('a', { class: 'btn', href: 'tel:' + o.rider.phone }, 'কল করুন')),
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

const show = kids => $('#main').replaceChildren(...kids.flat().filter(Boolean));
async function route() {
  clearInterval(poll);
  const x = location.hash.slice(1);
  try {
    if (!S) S = await api('shop');
    $('#contact').replaceChildren(h('a', { href: wa(S.rules.phone), rel: 'noopener' }, 'WhatsApp'), h('a', { class: 'call', href: 'tel:' + S.rules.phone }, 'কল করুন'));
    $('#foot').replaceChildren(h('b', {}, 'কি লাগবে'), h('p', {}, `ছনধরা বাজার। ফোন ও WhatsApp: ${bn(S.rules.phone)}`),
      h('p', {}, 'ছবিগুলো নমুনা, হাতে পাওয়া জিনিস দেখতে একটু আলাদা হতে পারে। ', h('a', { href: '/credits' }, 'ছবির সূত্র')));
    show(x.startsWith('t=') ? await trackView(x.slice(2)) : x === 'fordo' ? fordo() : home());
  } catch (e) {
    show([h('div', { class: 'empty' }, h('p', {}, e.message), h('button', { class: 'btn', onclick: route }, 'আবার চেষ্টা করুন'), h('a', { class: 'back', href: '#' }, 'বাজারে ফিরুন'))]);
  }
  if (S) drawBar();
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
