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
// একটা জায়গায় পিন। নীল গোলটা বোঝায় GPS কত মিটার এদিক-ওদিক হতে পারে
export function pinMap(p) {
  const tiles = h('div'), ring = h('div', { class: 'm-ring' }), pin = h('div', { class: 'm-pin' }, icon('pin'));
  const el = h('div', { class: 'map pinmap', role: 'img', 'aria-label': 'বাড়ির জায়গা, ম্যাপে' }, tiles, ring, pin, credit());
  let was = 0;
  new ResizeObserver(() => {
    const w = el.clientWidth, hh = el.clientHeight;
    if (!w || w === was) return;
    was = w;
    const perPx = z => 156543.03 * Math.cos(p.lat * Math.PI / 180) / 2 ** z;
    let z = 18; while (z > 11 && p.acc / perPx(z) > hh * .42) z--;
    const [x, y] = world(p, z), r = Math.max(9, p.acc / perPx(z));
    tiles.replaceChildren(...tilesFor({ x: Math.round(x - w / 2), y: Math.round(y - hh / 2), z, w, h: hh }));
    ring.style.width = ring.style.height = 2 * r + 'px';
  }).observe(el);
  return el;
}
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
