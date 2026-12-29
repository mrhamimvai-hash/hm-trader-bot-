// ছোট ম্যাপ: ডেলিভারির স্কুটার কোথায়, শুধু সেটুকু দেখায়। ছবি আসে OpenStreetMap থেকে
import { h } from './common.js';
import { scooter, icon } from './scooter.js';
const T = 256, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const world = (p, z) => { const n = T * 2 ** z, s = Math.sin(p.lat * Math.PI / 180); return [(p.lng + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
function tilesFor({ x, y, z, w, h: hh }) {
  const out = [];
  for (let i = Math.floor(x / T); i * T < x + w; i++) for (let j = Math.floor(y / T); j * T < y + hh; j++) {
    // পাতার ঠিকানায় অর্ডারের গোপন অংশ থাকে, তাই শুধু সাইটের নামটুকু পাঠাই
    const t = h('img', { alt: '', loading: 'lazy', referrerpolicy: 'strict-origin', src: `https://tile.openstreetmap.org/${z}/${i}/${j}.png` });
    t.style.left = i * T - x + 'px'; t.style.top = j * T - y + 'px'; t.onerror = () => t.remove(); out.push(t);
  }
  return out;
}
const credit = () => h('a', { class: 'm-by', href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap');
// একটা জায়গায় পিন, Google এর স্যাটেলাইট ম্যাপে: OpenStreetMap এ এই এলাকার বাড়িঘর আঁকা নেই, দেখে কিছু বোঝা যায় না
export const pinMap = p => h('iframe', { class: 'map pinmap', title: 'বাড়ির জায়গা, স্যাটেলাইট ম্যাপে', loading: 'lazy', allowfullscreen: true, referrerpolicy: 'no-referrer',
  src: `https://www.google.com/maps?q=${p.lat},${p.lng}&t=h&z=17&hl=bn&output=embed` });
export function liveMap() {
  const tiles = h('div'), bike = h('div', { class: 'm-bike' }, scooter()), house = h('div', { class: 'm-home' }, icon('home'));
  const el = h('div', { class: 'map', role: 'img', 'aria-label': 'ডেলিভারির লোক এখন কোথায়, তার ম্যাপ' }, tiles, house, bike,
    credit());
  let rider, home, view, last;
  const px = p => { const [x, y] = world(p, view.z); return [x - view.x, y - view.y]; };
  const put = (m, [x, y]) => { m.style.transform = `translate(${x}px,${y}px)`; };
  const inside = p => { const [x, y] = px(p); return x > 45 && y > 55 && x < view.w - 45 && y < view.h - 30; };
  // দুজনকেই ধরে এমন সবচেয়ে কাছের মাপ বেছে নেয়
  function fit(w, hh) {
    const pts = [rider, home].filter(Boolean);
    let z = 16, a;
    for (; z > 5; z--) { a = pts.map(p => world(p, z)); const d = i => Math.abs(a[0][i] - a.at(-1)[i]); if (d(0) < w - 110 && d(1) < hh - 110) break; }
    a = pts.map(p => world(p, z));
    view = { z, w, h: hh, x: Math.round((a[0][0] + a.at(-1)[0]) / 2 - w / 2), y: Math.round((a[0][1] + a.at(-1)[1]) / 2 - hh / 2) };
    tiles.replaceChildren(...tilesFor(view)); last = null;
  }
  function draw() {
    const w = el.clientWidth, hh = el.clientHeight;
    if (!rider || !w) return;
    if (!view || view.w !== w || view.h !== hh || !inside(rider) || (home && !inside(home))) fit(w, hh);
    const to = px(rider); put(bike, to);
    if (last && !calm) bike.animate([{ transform: `translate(${last[0]}px,${last[1]}px)` }, { transform: `translate(${to[0]}px,${to[1]}px)` }], { duration: 1200, easing: 'ease-in-out' });
    last = to; house.hidden = !home; if (home) put(house, px(home));
  }
  new ResizeObserver(draw).observe(el);
  return { el, update(r, hm) { rider = r; home = hm; requestAnimationFrame(draw); } };
}
