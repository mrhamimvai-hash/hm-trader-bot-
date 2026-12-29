// দোকানটা ফোনে অ্যাপ হিসেবে রাখা। ফেসবুকের ভেতরের ব্রাউজারে অ্যাপ নামে না, তাই সেখানে আগে ক্রোমে পাঠাই
import { h, toast, store } from './common.js';
const UA = navigator.userAgent, android = /Android/.test(UA), ios = /iPhone|iPad|iPod/.test(UA);
export const inApp = /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|Bytedance|; wv\)/.test(UA);
const asApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const DAY = 864e5, live = new Set();
let ask = null;
const redraw = () => live.forEach(f => f());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; store.set('app', null); redraw(); });
addEventListener('appinstalled', () => { ask = null; store.set('app', 1); redraw(); toast('নেমে গেছে। ফোনে সবুজ ব্যাগের ছবিটা খুঁজুন'); });

const chrome = () => `intent://${location.host}/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.origin + '/')};end`;
const HOW = inApp ? ['উপরের কোনায় তিন ফোঁটায় চাপ দিন', '“Open in browser” লেখায় চাপ দিন', 'দোকান খুললে “অ্যাপ নামান” চাপুন']
  : ios ? ['Safari-তে এই পাতা খুলুন', 'শেয়ার চিহ্নে চাপ দিন (চারকোনা ঘর, উপরে তীর)', '“Add to Home Screen”, তারপর “Add” চাপুন']
  : ['উপরে ডান কোনায় তিন ফোঁটায় চাপ দিন', '“Install app” বা “Add to Home screen” চাপুন', '“Install” চাপুন'];
function steps() {
  const d = h('dialog', { class: 'detail', 'aria-label': 'ফোনে অ্যাপ রাখুন', onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove() },
    h('button', { type: 'button', class: 'close', 'aria-label': 'বন্ধ করুন', onclick: () => d.close() }, '×'),
    h('div', { class: 'about how' }, h('img', { src: '/icon-192.png', alt: '', width: 72, height: 72 }), h('h2', {}, 'ফোনে অ্যাপ রাখুন'), h('ol', {}, HOW.map(t => h('li', {}, t)))));
  document.body.append(d); d.showModal();
}
async function install() {
  if (!ask) return steps();
  const e = ask; ask = null; // একটা অনুমতি একবারই চাওয়া যায়
  e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') { store.set('app', 1); redraw(); }
}
// ফেসবুক থেকে এলে লগইনের আগেই দেখাই, নাহলে ক্রোমে গিয়ে নাম-নম্বর আবার লিখতে হয়
export const toChrome = () => inApp && android ? h('div', { class: 'tochrome' }, h('a', { class: 'btn', href: chrome() }, 'ক্রোমে খুলুন'),
  h('button', { type: 'button', class: 'link', onclick: steps }, 'না খুললে এখানে চাপুন')) : null;

// always: "আমি" পাতায়, যেখানে "পরে" চাপলেও থেকে যায়
export function appCard(always) {
  if (asApp) return null;
  const box = h('section', { class: 'getapp' });
  const paint = () => {
    const on = !store.get('app') && (ask || android || ios) && (always || Date.now() - store.get('applater', 0) > 3 * DAY);
    box.hidden = !on;
    if (!on) return;
    box.replaceChildren(h('img', { src: '/icon-192.png', alt: '', width: 60, height: 60 }),
      h('div', {}, h('h2', {}, 'ফোনে অ্যাপ রাখুন'), h('p', {}, 'পরের বার এক চাপেই দোকান খুলবে')),
      toChrome() || h('button', { type: 'button', class: 'btn', onclick: install }, 'অ্যাপ নামান'),
      ...(always ? [] : [h('button', { type: 'button', class: 'later', 'aria-label': 'পরে নামাব, এখন সরান', onclick: () => { store.set('applater', Date.now()); redraw(); } }, '×')]));
  };
  live.clear(); live.add(paint); paint();
  return box;
}
