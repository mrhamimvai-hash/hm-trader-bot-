import { t } from './lang.js';
import { MISSIONS, SKINS, buy, claim, levelOf, newDay } from './profile.js';
const $ = s => document.querySelector(s), esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const COIN = '<svg class="coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M13.500 5 8 13h3.500L10 19l6-8.500h-3.600z"/></svg>';

/** name, level and coins at the top of the lobby */
export function showProfile(save, face) { const p = save.p, l = levelOf(p.xp); $('#pface').src = face; $('#pname').textContent = p.name || t('খেলোয়াড়'); $('#plevel').textContent = t('লেভেল {0}', l.level); $('#pxp').style.width = l.part * 100 + '%'; $('#coins').innerHTML = COIN + `<b>${p.coins}</b>`; newDay(p, today()); $('#m-missions').classList.toggle('dot', MISSIONS.some(m => !p.paid.includes(m.id) && (p.count[m.of] || 0) >= m.need)); }
export const today = () => new Date().toLocaleDateString('en-CA');

/** store, missions and record: one sheet with changing content */
export function openPanel(kind, save, changed) {
  const box = $('#panel'), p = save.p, body = $('#pbody'); box.hidden = false; $('#pmsg').textContent = ''; newDay(p, today());
  const draw = () => {
    if (kind === 'store') { $('#ptitle').textContent = t('গানের রং'); body.innerHTML = SKINS.map(s => `<button class="skin${p.skin === s.id ? ' on' : ''}" data-id="${s.id}"><i style="background:${s.look}"></i><b>${t(s.name)}</b><span>${p.skin === s.id ? t('পরে আছ') : p.owned.includes(s.id) ? t('পরো') : COIN + s.price}</span></button>`).join(''); }
    if (kind === 'missions') { $('#ptitle').textContent = t('আজকের মিশন'); body.innerHTML = MISSIONS.map(m => { const n = Math.min(m.need, p.count[m.of] || 0), paid = p.paid.includes(m.id), full = n >= m.need; return `<div class="mission"><div><b>${t(m.name, m.need)}</b><div class="bar"><span style="width:${(n / m.need) * 100}%"></span></div></div><em>${n}/${m.need}</em>${COIN}<strong>${m.coins}</strong><button data-id="${m.id}" ${full && !paid ? '' : 'disabled'}>${paid ? t('নেওয়া হয়েছে') : t('পুরস্কার নাও')}</button></div>`; }).join(''); }
    if (kind === 'record') { $('#ptitle').textContent = t('আমার রেকর্ড'); body.innerHTML = [[save.matches, 'ম্যাচ'], [save.wins, 'জয়'], [save.kills, 'কিল'], [save.matches ? (save.kills / save.matches).toFixed(1) : '0', 'প্রতি ম্যাচে কিল'], [p.xp, 'মোট XP'], [p.coins, 'কয়েন']].map(([a, b]) => `<div class="fact"><b>${a}</b><span>${t(b)}</span></div>`).join(''); }
  };
  body.className = kind; body.onclick = e => { const id = e.target.closest('button')?.dataset.id; if (!id) return; const ok = kind === 'store' ? buy(p, id) : claim(p, id); $('#pmsg').textContent = ok ? (kind === 'missions' ? t('{0} কয়েন পেলে', MISSIONS.find(m => m.id === id).coins) : '') : t('কয়েন কম আছে, ম্যাচ খেলে আয় করো'); draw(); changed(ok); }; draw(); $('#pclose').onclick = () => { box.hidden = true; };
}
export { COIN, esc };
