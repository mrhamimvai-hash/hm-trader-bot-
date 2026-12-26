import { t } from './lang.js';
/** the parts of the screen a player can move, resize and fade */
export const PARTS = ['mini', 'zone', 'stats', 'feed', 'guns', 'me', 'leave', 'base', 'b-fire', 'b-fire2', 'b-run', 'b-ads', 'b-jump', 'b-crouch', 'b-prone', 'b-reload', 'b-heal', 'b-wall', 'b-skill', 'team', 'b-exit', 'b-left', 'b-right', 'b-brake', 'b-gas'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = v => typeof v === 'number' && Number.isFinite(v);
/** centre of a part as a share of the screen, kept fully visible */
export function place(cx, cy, w, h, s, W, H) { const a = Math.min((w * s) / 2, W / 2), b = Math.min((h * s) / 2, H / 2); return { x: clamp(cx, a, W - a) / W, y: clamp(cy, b, H - b) / H }; }
export function clean(l) { const o = {}; for (const id of PARTS) { const v = l?.[id]; if (!v || !num(v.x) || !num(v.y)) continue; o[id] = { x: clamp(v.x, 0, 1), y: clamp(v.y, 0, 1), s: clamp(num(v.s) ? v.s : 1, 0.5, 2), o: clamp(num(v.o) ? v.o : 1, 0.15, 1) }; } return o; }
export function applyLayout(l) {
  for (const id of PARTS) { const e = document.getElementById(id), v = l[id]; if (!e) continue; const c = e.style; if (!v) { for (const k of ['left', 'top', 'right', 'bottom', 'margin', 'transform', '--o']) c.removeProperty(k); continue; } c.left = v.x * 100 + '%'; c.top = v.y * 100 + '%'; c.right = c.bottom = 'auto'; c.margin = '0'; c.transform = `translate(-50%,-50%) scale(${v.s})`; c.setProperty('--o', v.o); }
}
/** the editing screen: drag a part, change its size and strength, then save */
export function openEditor(saved, done) {
  const $ = s => document.querySelector(s), hud = $('#hud'), bar = $('#editbar'), size = $('#esize'), fade = $('#efade'); let l = JSON.parse(JSON.stringify(saved ?? null)), on = null, drag = null;
  const was = hud.hidden, lobby = $('#lobby').hidden; hud.hidden = bar.hidden = false; $('#lobby').hidden = true; document.body.classList.add('editing'); hud.classList.remove('air', 'scoped', 'incar', 'driver', 'out'); applyLayout(l);
  const now = id => { if (l[id]) return l[id]; const r = document.getElementById(id).getBoundingClientRect(); return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, s: 1, o: 1 }; };
  const pick = id => { on = id; for (const p of PARTS) document.getElementById(p)?.classList.toggle('picked', p === id); size.disabled = fade.disabled = !id; if (id) { const v = now(id); size.value = v.s; fade.value = v.o; } $('#ehelp').textContent = id ? t('টেনে সরাও, এখান থেকে মাপ বদলাও') : t('যেটা বদলাতে চাও, সেটায় চাপ দাও'); };
  const put = (id, v) => { const e = document.getElementById(id); l[id] = { ...v, ...place(v.x * innerWidth, v.y * innerHeight, e.offsetWidth, e.offsetHeight, v.s, innerWidth, innerHeight) }; applyLayout(l); };
  const down = e => { const el = e.target.closest?.(PARTS.map(p => '#' + p).join()); e.preventDefault(); e.stopPropagation(); if (!el) return pick(null); pick(el.id); const v = now(el.id); drag = { id: el.id, pid: e.pointerId, dx: v.x * innerWidth - e.clientX, dy: v.y * innerHeight - e.clientY }; };
  const move = e => { if (!drag || e.pointerId !== drag.pid) return; e.stopPropagation(); put(drag.id, { ...now(drag.id), x: (e.clientX + drag.dx) / innerWidth, y: (e.clientY + drag.dy) / innerHeight }); }, up = e => { if (drag && e.pointerId === drag.pid) drag = null; }, stop = e => { e.stopPropagation(); e.preventDefault(); };
  hud.addEventListener('pointerdown', down, true); hud.addEventListener('click', stop, true); addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  size.oninput = () => on && put(on, { ...now(on), s: +size.value }); fade.oninput = () => on && put(on, { ...now(on), o: +fade.value });
  const close = keep => { hud.removeEventListener('pointerdown', down, true); hud.removeEventListener('click', stop, true); removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); pick(null); document.body.classList.remove('editing', 'editcar'); bar.hidden = true; hud.hidden = was; $('#lobby').hidden = lobby; applyLayout(keep ? l : saved); done(keep ? l : saved); };
  $('#emore').onclick = () => bar.classList.toggle('small');
  $('#ecar').onclick = () => { document.body.classList.toggle('editcar'); pick(null); };
  $('#esave').onclick = () => close(true); $('#eexit').onclick = () => close(false); $('#ereset').onclick = () => { l = {}; applyLayout(l); pick(null); }; pick(null);
}
