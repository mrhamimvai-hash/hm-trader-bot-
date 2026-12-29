import { landmark } from './places.js';
// সব লেখা textContent দিয়ে বসে, তাই কাস্টমারের লেখা কখনো কোড হয়ে চলে না
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (['value', 'checked', 'disabled', 'selected'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x)));
  return el;
}
// নিজের তোলা ছবি থাকলে সেটা, না থাকলে তালিকার সাথে রাখা ছবি, তাও না থাকলে আইকন
export const pic = p => {
  const icon = h('span', { class: 'emoji', 'aria-hidden': 'true' }, p.emoji);
  if (!p.photo && !p.img) return icon;
  const img = h('img', { src: p.photo ? `/img/p/${p.id}?v=${p.photo}` : `/photos/${p.img}.webp?v=2`, class: p.photo ? 'own' : null, alt: '', width: 400, height: 400, loading: 'lazy' });
  img.addEventListener('error', () => img.replaceWith(icon));
  return img;
};
export const $ = s => document.querySelector(s);
export const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
export const taka = n => '৳' + Number(n).toLocaleString('bn-BD');
export const qtyText = (q, unit) => {
  if (unit === 'কেজি' && q < 1) return `${bn(Math.round(q * 1000))} গ্রাম`;
  return `${bn(Math.round(q * 100) / 100)} ${unit}`.trim();
};
export const dateText = d => new Date(d + 'T00:00:00+06:00').toLocaleDateString('bn-BD', { timeZone: 'Asia/Dhaka', weekday: 'long', day: 'numeric', month: 'long' });
export const SLOT = { am: 'সকাল', pm: 'বিকাল', urgent: 'জরুরি' };
export const clock = t => { const [a, m] = t.split(':').map(Number); return `${bn(a % 12 || 12)}${m ? ':' + bn(String(m).padStart(2, '0')) : ''}টার`; };
export const PAY = { cod: 'হাতে নগদ', bkash: 'bKash', nagad: 'Nagad' };
export const STATUS = { new: 'নতুন', confirmed: 'নিশ্চিত', out: 'রাস্তায়', delivered: 'পৌঁছেছে', cancelled: 'বাতিল' };
export async function api(path, data, opt = {}) {
  let res;
  try {
    res = await fetch('/api/' + path, data === undefined ? {} : { method: 'POST', headers: { 'content-type': opt.type || 'application/json' }, body: opt.type ? data : JSON.stringify(data) });
  } catch { throw Object.assign(new Error('ইন্টারনেট নেই, সংযোগ দেখে আবার চেষ্টা করুন'), { status: 0 }); }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(bn(out.error || 'সমস্যা হয়েছে, আবার চেষ্টা করুন')), out, { status: res.status });
  return out;
}
let timer;
export function toast(msg, isError) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show' + (isError ? ' err' : '');
  clearTimeout(timer); timer = setTimeout(() => t.className = '', isError ? 5000 : 2500);
}
// বোতাম একবার চাপলে কাজ শেষ না হওয়া পর্যন্ত বন্ধ থাকে
export const act = fn => async e => {
  const b = e.currentTarget; e.preventDefault?.();
  const btn = b.tagName === 'FORM' ? b.querySelector('[type=submit]') : b;
  if (btn.disabled) return;
  btn.disabled = true;
  try { await fn(e, b); } catch (x) { toast(x.message, true); if (x.status === 401) dispatchEvent(new Event('logged-out')); }
  finally { btn.disabled = false; }
};
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint));
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('kl-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('kl-' + k, JSON.stringify(v)); } catch { /* জায়গা নেই */ } },
};

export const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'এইমাত্র' : m < 60 ? `${bn(m)} মিনিট আগে` : m < 1440 ? `${bn(Math.round(m / 60))} ঘণ্টা আগে` : `${bn(Math.round(m / 1440))} দিন আগে`; };
// অ্যাডমিন ও ডেলিভারির জন্য: চাপলে Google Maps এ রাস্তা খোলে
export const accText = a => a > 100 ? `মোটামুটি, ${bn(Math.round(a))} মিটার এদিক-ওদিক হতে পারে` : `${bn(Math.max(3, Math.round(a)))} মিটারের মধ্যে সঠিক`;
export const mapRow = (o, map) => o.lat == null ? null : h('div', { class: 'maprow' }, h('b', {}, 'কাস্টমারের লোকেশন'), h('small', {}, `${ago(o.loc_at)} নেওয়া, ${accText(o.acc)}${o.acc > 100 ? '। ফোন করে মিলিয়ে নিন' : ''}`),
  landmark(o, bn) && h('span', { class: 'spotname' }, landmark(o, bn)),
  map({ lat: o.lat, lng: o.lng, acc: o.acc }), h('div', { class: 'acts' }, h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}` }, 'ম্যাপে রাস্তা দেখুন'),
    h('a', { class: 'btn plain', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps?q=${o.lat},${o.lng}&t=k&z=19` }, 'স্যাটেলাইটে বাড়ি দেখুন')));

const LOC_ERR = { 1: 'লোকেশনের অনুমতি বন্ধ। ব্রাউজারের ঠিকানার পাশের তালা চেপে Location চালু করুন। ফেসবুকের ভেতর থেকে খুললে Chrome এ খুলে নিন', 2: 'লোকেশন পাওয়া যাচ্ছে না, ফোনের Location (GPS) চালু করুন', 3: 'লোকেশন পেতে দেরি হচ্ছে, খোলা জায়গায় গিয়ে আবার চাপুন' };
const locError = e => new Error(LOC_ERR[e.code] || 'লোকেশন পাওয়া যাচ্ছে না');
export const point = p => ({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
export const GPS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 };
// প্রথম মাপটা অনেক সময় টাওয়ার থেকে আসে, শত মিটার ভুল থাকে। তাই GPS ঠিক হওয়া পর্যন্ত দেখে সবচেয়ে নিখুঁতটা নিই
export const whereAmI = ({ good = 12, onfix } = {}) => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error('এই ফোনে লোকেশন চলে না'));
  let best = null, err = { code: 3 }, soft;
  const end = () => { navigator.geolocation.clearWatch(id); clearTimeout(soft); clearTimeout(hard); best ? ok(best) : no(locError(err)); };
  const hard = setTimeout(end, 30000);
  const id = navigator.geolocation.watchPosition(p => {
    const x = point(p);
    if (!best || x.acc < best.acc) { best = x; onfix?.(best); }
    soft ??= setTimeout(end, 15000);
    if (best.acc <= good) setTimeout(end, 0);
  }, e => { err = e; if (e.code === 1) setTimeout(end, 0); }, GPS);
});

export const stars = n => h('span', { class: 'stars', role: 'img', 'aria-label': `৫ এর মধ্যে ${bn(n)} তারা` }, [1, 2, 3, 4, 5].map(i => h('i', { class: i <= Math.round(n) ? 'on' : '' }, '★')));
