// ছোট ম্যাপ: ডেলিভারির স্কুটার কোথায়, শুধু সেটুকু দেখায়। নিচে Google এর স্যাটেলাইট ম্যাপ, স্কুটার আর বাড়ি আমরা উপরে বসাই
import { h } from './common.js';
import { scooter, icon } from './scooter.js';
const T = 256, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const world = (p, z) => { const n = T * 2 ** z, s = Math.sin(p.lat * Math.PI / 180); return [(p.lng + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
const spot = (x, y, z) => { const n = T * 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180].map(v => v.toFixed(7)); };
// একটা জায়গায় পিন, Google এর স্যাটেলাইট ম্যাপে: OpenStreetMap এ এই এলাকার বাড়িঘর আঁকা নেই, দেখে কিছু বোঝা যায় না
export const pinMap = p => h('iframe', { class: 'map pinmap', title: 'বাড়ির জায়গা, স্যাটেলাইট ম্যাপে', loading: 'lazy', allowfullscreen: true, referrerpolicy: 'no-referrer',
  src: `https://www.google.com/maps?q=${p.lat},${p.lng}&t=h&z=17&hl=bn&output=embed` });
export function liveMap() {
  const ground = h('div'), bike = h('div', { class: 'm-bike' }, scooter()), house = h('div', { class: 'm-home' }, icon('home'));
  const el = h('div', { class: 'map', role: 'img', 'aria-label': 'ডেলিভারির লোক এখন কোথায়, তার ম্যাপ',
    onclick: () => rider && window.open(`https://www.google.com/maps/search/?api=1&query=${rider.lat},${rider.lng}`, '_blank', 'noopener') }, ground, house, bike);
  let rider, home, view, last;
  const px = p => { const [x, y] = world(p, view.z); return [x - view.x, y - view.y]; };
  const put = (m, [x, y]) => { m.style.transform = `translate(${x}px,${y}px)`; };
  const inside = p => { const [x, y] = px(p); return x > 45 && y > 55 && x < view.w - 45 && y < view.h - 30; };
  const pair = () => [rider, home].filter(Boolean);
  // দুজনকেই ধরে এমন সবচেয়ে কাছের মাপ
  function best(w, hh) {
    let z = 17;
    for (; z > 5; z--) { const a = pair().map(p => world(p, z)), d = i => Math.abs(a[0][i] - a.at(-1)[i]); if (d(0) < w - 110 && d(1) < hh - 110) break; }
    return z;
  }
  function fit(w, hh) {
    const z = best(w, hh), a = pair().map(p => world(p, z));
    view = { z, w, h: hh, x: Math.round((a[0][0] + a.at(-1)[0]) / 2 - w / 2), y: Math.round((a[0][1] + a.at(-1)[1]) / 2 - hh / 2) };
    // আঙুলে ম্যাপ সরলে স্কুটার ভুল জায়গায় দেখাত, তাই এটা শুধু দেখার
    ground.replaceChildren(h('iframe', { title: 'স্যাটেলাইট ম্যাপ', tabindex: -1, referrerpolicy: 'no-referrer', src: `https://www.google.com/maps?ll=${spot(view.x + w / 2, view.y + hh / 2, z)}&t=h&z=${z}&hl=bn&output=embed` }));
    last = null;
  }
  function draw() {
    const w = el.clientWidth, hh = el.clientHeight;
    if (!rider || !w) return;
    if (!view || view.w !== w || view.h !== hh || !inside(rider) || (home && !inside(home)) || best(w, hh) > view.z + 1) fit(w, hh);
    const to = px(rider); put(bike, to);
    if (last && !calm) bike.animate([{ transform: `translate(${last[0]}px,${last[1]}px)` }, { transform: `translate(${to[0]}px,${to[1]}px)` }], { duration: 1200, easing: 'ease-in-out' });
    last = to; house.hidden = !home; if (home) put(house, px(home));
  }
  new ResizeObserver(draw).observe(el);
  return { el, update(r, hm) { rider = r; home = hm; requestAnimationFrame(draw); } };
}
