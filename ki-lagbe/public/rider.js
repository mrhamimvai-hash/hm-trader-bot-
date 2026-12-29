import { h, $, bn, taka, qtyText, dateText, SLOT, api, toast, act, field, mapLink } from './common.js';
const show = (...k) => $('#main').replaceChildren(...k.flat(9).filter(Boolean));
addEventListener('logged-out', login);
function login() {
  const c = h('input', { required: true, autocomplete: 'off', autocapitalize: 'characters' });
  show(h('form', { class: 'login', onsubmit: act(async () => { await api('rider/login', { code: c.value }); await draw(); }) },
    h('h1', {}, 'ডেলিভারি লগইন'), field('লগইন কোড', c, 'দোকান থেকে পাওয়া ১০ অক্ষরের কোড'), h('button', { class: 'btn big', type: 'submit' }, 'লগইন করুন')));
}
async function draw() {
  const { rider, orders } = await api('rider/orders');
  show(h('div', { class: 'bar2' }, h('h1', {}, rider), h('button', { class: 'btn plain', onclick: act(draw) }, 'রিফ্রেশ'), h('button', { class: 'link', onclick: act(async () => { await api('rider/logout', {}); login(); }) }, 'লগআউট')),
    h('p', { class: 'notice' }, 'মাল দরজায় দেবেন, ঘরে ঢুকবেন না।'),
    !orders.length && h('p', { class: 'empty' }, 'এখন কোনো ডেলিভারি নেই।'),
    orders.map(o => {
      const code = h('input', { inputmode: 'numeric', maxlength: 4, required: true, autocomplete: 'off' });
      return h('article', { class: 'order' }, h('header', {}, h('div', {}, h('b', {}, `#${bn(o.id)} ${o.name}`), h('p', {}, o.area)), h('b', {}, o.due ? `নেবেন ${taka(o.due)}` : 'টাকা দেওয়া আছে')),
        h('p', {}, o.address), mapLink(o), o.note && h('p', {}, 'কথা: ' + o.note), h('p', {}, `${dateText(o.slot_date)}, ${SLOT[o.slot]}`),
        h('details', {}, h('summary', {}, `${bn(o.items.length)} পদ মিলিয়ে নিন`), h('table', {}, o.items.map(i => h('tr', {}, h('td', {}, i.name), h('td', {}, qtyText(i.qty, i.unit)))))),
        h('div', { class: 'acts' }, h('a', { class: 'btn plain', href: 'tel:' + o.phone }, 'কল করুন'),
          o.status === 'confirmed' && h('button', { class: 'btn', onclick: act(async () => { await api(`rider/orders/${o.id}/out`, {}); await draw(); }) }, 'রওনা দিলাম')),
        o.status === 'out' && (o.code_fails >= 5 ? h('p', { class: 'notice' }, 'কোড ৫ বার ভুল হয়েছে, দোকানে ফোন দিন।') :
          h('form', { onsubmit: act(async () => { await api(`rider/orders/${o.id}/deliver`, { code: code.value }); await draw(); toast('ডেলিভারি শেষ হয়েছে'); }) }, field('কাস্টমারের ৪ সংখ্যার কোড', code), h('button', { class: 'btn big', type: 'submit' }, 'ডেলিভারি শেষ'))));
    }));
}
// কাস্টমারের নতুন লোকেশন আনে, তবে কোড লেখার বা লিস্ট মেলানোর সময় পাতা বদলায় না
setInterval(() => { if (!document.hidden && $('.order') && !$('details[open]') && ![...document.querySelectorAll('input')].some(i => i.value || i === document.activeElement)) draw().catch(() => {}); }, 30000);
draw().catch(e => e.status === 401 ? login() : show(h('p', { class: 'empty' }, e.message)));
