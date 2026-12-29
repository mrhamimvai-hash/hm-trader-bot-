import { h, $, bn, taka, qtyText, dateText, SLOT, api, toast, act, field, mapRow, store, point, GPS, whereAmI } from './common.js';
import { pinMap } from './map.js';
const show = (...k) => $('#main').replaceChildren(...k.flat(9).filter(Boolean));
addEventListener('logged-out', login);
function login() {
  const c = h('input', { required: true, autocomplete: 'off', autocapitalize: 'characters' });
  show(h('form', { class: 'login', onsubmit: act(async () => { await api('rider/login', { code: c.value }); await draw(); }) },
    h('h1', {}, 'ডেলিভারি লগইন'), field('লগইন কোড', c, 'দোকান থেকে পাওয়া ১০ অক্ষরের কোড'), h('button', { class: 'btn big', type: 'submit' }, 'লগইন করুন')));
}
// রাস্তায় থাকা অবস্থায় কাস্টমারকে জায়গা দেখায়। পাতা সামনে থাকলেই চলে, তাই স্ক্রিনও জাগিয়ে রাখি
let share = null, lock = null;
const awake = async () => { try { if (share && !document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* না পারলেও চলবে */ } };
document.addEventListener('visibilitychange', awake);
function halt() { if (!share) return; navigator.geolocation.clearWatch(share.id); clearInterval(share.tick); share = null; lock?.release().catch(() => {}); lock = null; }
const send = async p => api('rider/location', p);
async function begin() {
  const p = await whereAmI({ good: 100 }); await send(p); halt();
  const me = share = { p, t: Date.now() };
  me.id = navigator.geolocation.watchPosition(x => { me.p = point(x); me.t = Date.now(); }, () => {}, GPS);
  me.tick = setInterval(() => { if (Date.now() - me.t < 60000) send(me.p).catch(e => { if (share === me && [401, 409].includes(e.status)) { halt(); if (e.status === 409) draw().catch(() => {}); } }); }, 10000);
  store.set('share', 1); awake();
}
async function end() { halt(); store.set('share', null); await api('rider/location', { stop: true }); }
let tried = false, was = '';
async function draw(auto) {
  const got = await api('rider/orders'), { rider, orders } = got;
  // নিজে থেকে রিফ্রেশে কিছু না বদলালে পাতা আর ম্যাপ আবার আনি না
  if (auto === true && was === JSON.stringify(got)) return;
  was = JSON.stringify(got);
  const out = orders.some(o => o.status === 'out');
  if (!out) halt();
  // পাতা রিফ্রেশ হলে আগের মতো নিজে থেকে আবার চালু হয়
  if (out && !share && !tried && store.get('share', null)) { tried = true; begin().then(draw).catch(e => toast(e.message, true)); }
  show(h('div', { class: 'bar2' }, h('h1', {}, rider), h('button', { class: 'btn plain', onclick: act(draw) }, 'রিফ্রেশ'), h('button', { class: 'link', onclick: act(async () => { await end(); await api('rider/logout', {}); login(); }) }, 'লগআউট')),
    h('p', { class: 'notice' }, 'মাল দরজায় দেবেন, ঘরে ঢুকবেন না।'),
    out && h('div', { class: 'locbox' }, h('button', { type: 'button', class: 'locbtn' + (share ? ' on' : ''), onclick: act(async () => { if (share) await end(); else await begin(); await draw(); }) },
      h('span', {}, h('b', {}, share ? 'কাস্টমার আপনাকে ম্যাপে দেখছে' : 'কাস্টমারকে ম্যাপে লোকেশন দেখান'), h('small', {}, share ? 'এই পাতা সামনে খোলা রাখুন। বন্ধ করতে চাপুন' : 'এখন বন্ধ আছে, চালু করতে চাপুন')))),
    !orders.length && h('p', { class: 'empty' }, 'এখন কোনো ডেলিভারি নেই।'),
    orders.map(o => {
      const code = h('input', { inputmode: 'numeric', maxlength: 4, required: true, autocomplete: 'off' });
      return h('article', { class: 'order' }, h('header', {}, h('div', {}, h('b', {}, `#${bn(o.id)} ${o.name}`), h('p', {}, o.area)), h('b', {}, o.due ? `নেবেন ${taka(o.due)}` : 'টাকা দেওয়া আছে')),
        h('p', {}, o.address), mapRow(o, pinMap), o.note && h('p', {}, 'কথা: ' + o.note), h('p', {}, `${dateText(o.slot_date)}, ${SLOT[o.slot]}`),
        h('details', {}, h('summary', {}, `${bn(o.items.length)} পদ মিলিয়ে নিন`), h('table', {}, o.items.map(i => h('tr', {}, h('td', {}, i.name), h('td', {}, qtyText(i.qty, i.unit)))))),
        h('div', { class: 'acts' }, h('a', { class: 'btn plain', href: 'tel:' + o.phone }, 'কল করুন'),
          o.status === 'confirmed' && h('button', { class: 'btn', onclick: act(async () => { await api(`rider/orders/${o.id}/out`, {}); if (!share) await begin().catch(e => toast(e.message, true)); await draw(); }) }, 'রওনা দিলাম')),
        o.status === 'out' && (o.code_fails >= 5 ? h('p', { class: 'notice' }, 'কোড ৫ বার ভুল হয়েছে, দোকানে ফোন দিন।') :
          h('form', { onsubmit: act(async () => { await api(`rider/orders/${o.id}/deliver`, { code: code.value }); await draw(); toast('ডেলিভারি শেষ হয়েছে'); }) }, field('কাস্টমারের ৪ সংখ্যার কোড', code), h('button', { class: 'btn big', type: 'submit' }, 'ডেলিভারি শেষ'))));
    }));
}
// কাস্টমারের নতুন লোকেশন আনে, তবে কোড লেখার বা লিস্ট মেলানোর সময় পাতা বদলায় না
setInterval(() => { if (!document.hidden && $('.order') && !$('details[open]') && ![...document.querySelectorAll('input')].some(i => i.value || i === document.activeElement)) draw(true).catch(() => {}); }, 30000);
draw().catch(e => e.status === 401 ? login() : show(h('p', { class: 'empty' }, e.message)));
