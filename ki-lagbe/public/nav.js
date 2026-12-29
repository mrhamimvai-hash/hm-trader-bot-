// নিচের কাঁচের বার: যে পাতায় আছেন তার বলটা খাঁজে বসে, চাপলে তরলের মতো গড়িয়ে যায়
import { h, $, bn } from './common.js';
import { icon } from './scooter.js';
const TAB = [['', 'home', 'হোম'], ['orders', 'list', 'অর্ডার'], ['fordo', 'bag', 'ব্যাগ'], ['me', 'me', 'আমি']];
const H = 66, R = 30, PAD = 16, DIP = 34, WIDE = 52, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NS = 'http://www.w3.org/2000/svg', s = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); e.append(...k); return e; };
let ui, x = null, v = 0, goal = 0, w = 0, raf = 0, last = 0, shown = -1;

function build() {
  const shine = s('radialGradient', { id: 'navglow', gradientUnits: 'userSpaceOnUse', cy: 10, r: 78 }, s('stop', { offset: '.35', 'stop-color': '#ffd27a' }), s('stop', { offset: 1, 'stop-color': '#ffd27a', 'stop-opacity': 0 }));
  const edge = s('path', { class: 'n-edge' }), glow = s('path', { class: 'n-glow', stroke: 'url(#navglow)' });
  ui = { shine, edge, glow, glass: h('div', { class: 'n-glass' }), ball: h('div', { class: 'n-ball', 'aria-hidden': 'true' }, TAB.map(t => icon(t[1]))),
    links: TAB.map(([k, i, t]) => h('a', { href: '#' + k }, h('span', {}, icon(i)), h('b', {}, t))), badge: h('i') };
  ui.links[2].firstChild.append(ui.badge);
  $('#nav').replaceChildren(ui.glass, s('svg', { 'aria-hidden': 'true' }, s('defs', {}, shine), edge, glow), ...ui.links, ui.ball);
  new ResizeObserver(() => { w = $('#nav').clientWidth; if (w) aim(true); }).observe($('#nav'));
}
// উপরের দাগ: গোল কোনা আর খাঁজ, যেটা বেশি নিচে সেটাই
function outline(dip) {
  const top = p => {
    const c = Math.min(p, w - p), corner = c < R ? R - Math.sqrt(R * R - (R - c) ** 2) : 0, t = Math.abs(p - x) / WIDE;
    return Math.max(corner, t < 1 ? dip * (1 + Math.cos(Math.PI * t)) / 2 : 0);
  };
  let d = `M0 ${R}`;
  for (let p = 0; p <= w; p += 1.5) d += `L${p.toFixed(1)} ${top(p).toFixed(2)}`;
  return d + `L${w} ${R}V${H - R}A${R} ${R} 0 0 1 ${w - R} ${H}H${R}A${R} ${R} 0 0 1 0 ${H - R}Z`;
}
function paint() {
  const fast = Math.min(1, Math.abs(v) / 1500), d = outline(DIP * (1 - fast * .3));
  ui.glass.style.clipPath = `path("${d}")`;
  ui.edge.setAttribute('d', d); ui.glow.setAttribute('d', d); ui.shine.setAttribute('cx', x);
  ui.ball.style.transform = `translate(${x}px,${fast * 5}px) scale(${1 + fast * .16},${1 - fast * .12})`;
  const near = Math.max(0, Math.min(TAB.length - 1, Math.floor((x - PAD) / ((w - PAD * 2) / TAB.length))));
  if (near !== shown) { shown = near; [...ui.ball.children].forEach((e, i) => e.classList.toggle('on', i === near)); ui.links.forEach((e, i) => e.classList.toggle('under', i === near)); }
}
function step(t) {
  let left = Math.min(.05, (t - last) / 1000 || .016); last = t;
  for (; left > 0; left -= .004) { v += ((goal - x) * 230 - v * 23) * .004; x += v * .004; }
  if (Math.abs(goal - x) < .3 && Math.abs(v) < 4) { x = goal; v = 0; raf = 0; } else raf = requestAnimationFrame(step);
  paint();
}
function aim(jump) {
  const i = ui.links.findIndex(a => a.hasAttribute('aria-current'));
  goal = PAD + (w - PAD * 2) / TAB.length * (Math.max(0, i) + .5);
  if (x === null || jump || calm) { cancelAnimationFrame(raf); raf = 0; x = goal; v = 0; paint(); } else if (!raf && x !== goal) { last = performance.now(); raf = requestAnimationFrame(step); }
}
export function drawNav(n) {
  if (!ui) build();
  const at = location.hash.slice(1), on = at.startsWith('t=') ? 'orders' : at.startsWith('k=') || at === 'reviews' ? '' : at;
  ui.links.forEach((a, i) => TAB[i][0] === on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  ui.badge.hidden = !n; ui.badge.textContent = bn(n);
  if (w) aim();
}
