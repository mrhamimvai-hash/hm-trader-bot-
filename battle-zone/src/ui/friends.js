/** Friends and the room: the panel, the three places beside me in the lobby, the start button and the call of a friend. */
import { t } from './lang.js'; import { esc } from './lobby.js';
const $ = s => document.querySelector(s), PLUS = '<svg viewBox="0 0 24 24"><path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/></svg>';
const WHY = { net: 'সার্ভারে পৌঁছানো যাচ্ছে না। নেট দেখে আবার চেষ্টা করো।', nobody: 'এই UID-তে কেউ নেই', self: 'এটা তোমার নিজের UID', noroom: 'এই কোডে কোনো রুম নেই', full: 'জায়গা নেই, ভরে গেছে', playing: 'ওরা এখন ম্যাচে আছে, শেষ হলে ঢোকো', version: 'দুজনের গেমের ভার্সন আলাদা, দুজনেই নতুন অ্যাপ নাও', friend: 'আগে বন্ধু হতে হবে', slow: 'একটু থেমে আবার চেষ্টা করো', login: 'আবার লগইন করো', nologin: 'এই লগইন এখনো চালু হয়নি', key: 'কোডটা মিলছে না, আবার দেখে লেখো', code: 'লগইনের সময় পার হয়ে গেছে, আবার চেষ্টা করো' };
export const why = e => t(WHY[e?.why] || 'কাজ হয়নি, আবার চেষ্টা করো');

/** ctx: { net, save, play, face, opts() , redraw(), start(), mode } */
export function buildFriends(ctx) {
  const { net, play } = ctx; let open = false, busy = false, call = null, callT; const say = s => { $('#pmsg').textContent = s; };
  const act = async (f, done) => { if (busy) return; busy = true; try { const r = await f(); if (open) say(done ? done(r) : ''); } catch (e) { if (!e.why) console.error(e); if (open) say(why(e)); else ctx.note(why(e)); } busy = false; lists(); ctx.redraw(); };
  const row = (p, right, sub) => `<div class="friend${p.on ? ' on' : ''}"><img src="${ctx.face(p.char || 'neel')}" alt=""><div><b>${esc(p.name)}</b><i>${sub}</i></div>${right}</div>`, btn = (a, id, text, cls = '') => `<button data-act="${a}" data-who="${id}" class="${cls}">${t(text)}</button>`;
  function lists() {
    const list = $('#flist'); if (!open || !list) return; const r = net.room, inRoom = id => r?.people.some(p => p.id === id);
    $('#froom').innerHTML = r ? `<p class="code"><span>${t('রুম কোড')}</span><b>${r.code}</b>${btn('quit', '', 'রুম ছাড়ো', 'ghost')}</p>` + r.people.map(p => `<span class="seat${p.on ? '' : ' off'}">${p.id === r.host ? '★ ' : ''}${esc(p.name)}</span>`).join('') : `<div class="ask">${btn('open', '', 'নতুন রুম খোলো', 'go')}</div>`;
    list.innerHTML = (net.up === false ? `<p class="bad">${t(WHY.net)}<small>${esc([net.fault, navigator.onLine ? 'online' : 'offline', /Chrome\/\d+/.exec(navigator.userAgent)?.[0], __VERSION__].filter(Boolean).join(' · '))}</small></p>` : '') + net.asks.map(p => row(p, btn('yes', p.id, 'রাজি', 'go') + btn('drop', p.id, 'না', 'ghost'), t('বন্ধু হতে চায়'))).join('') + [...net.friends].sort((a, b) => b.on - a.on).map(p => row(p, (inRoom(p.id) ? `<em>${t('রুমে আছে')}</em>` : p.on ? btn('call', p.id, 'ডাকো', 'go') : '') + btn('drop', p.id, 'বাদ', 'ghost'), t(p.on ? 'অনলাইনে আছে' : 'অফলাইন'))).join('') + net.sent.map(p => row(p, btn('drop', p.id, 'ফেরত নাও', 'ghost'), t('উত্তর দেয়নি এখনো'))).join('') || `<p>${t('এখনো কোনো বন্ধু নেই। বন্ধুর UID লিখে যোগ করো, অথবা রুমের কোড বলো।')}</p>`;
  }
  const html = () => `<div class="fcols"><div><p class="uid">${t('তোমার UID')} <b>${net.id || '-'}</b></p><form data-form="ask" class="ask"><input id="fuid" inputmode="numeric" maxlength="12" autocomplete="off" aria-label="UID"><button class="go">${t('বন্ধু যোগ করো')}</button></form><div id="froom"></div><form data-form="join" class="ask"><input id="fcode" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="${t('রুম কোড')}"><button class="go">${t('কোড দিয়ে ঢোকো')}</button></form></div><div id="flist"></div></div>`;
  function show(body) {
    open = true; body.innerHTML = html(); lists(); net.beat().catch(() => lists()); $('#fuid').placeholder = t('বন্ধুর UID'); $('#fcode').placeholder = t('রুম কোড');
    body.onsubmit = e => { e.preventDefault(); play('ui'); const f = e.target.dataset.form, box = e.target.querySelector('input'), v = box.value.trim(); if (!v) return; box.blur(); if (f === 'ask') act(() => net.ask(v), r => { box.value = ''; return r.ok ? t('{0} এখন তোমার বন্ধু', r.name) : t('{0}-কে জানানো হয়েছে', r.name); }); else act(() => net.join(v), () => { box.value = ''; return t('রুমে ঢুকেছ'); }); };
    let sure = null; body.onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; play('ui'); const { act: a, who } = b.dataset; if (a === 'drop' && net.friends.some(f => f.id === who) && sure !== who) { sure = who; b.textContent = t('সত্যি?'); return; } sure = null;
      act({ open: () => net.open(ctx.opts()), quit: () => net.quit(), yes: () => net.ask(who), drop: () => net.drop(who), call: async () => { if (!net.room) await net.open(ctx.opts()); return net.call(who); } }[a], () => (a === 'call' ? t('ডাক পাঠানো হয়েছে') : '')); };
  }
  /** a friend calls me into his room */
  function ring(c) { if (net.room?.code === c.room) return; call = c; $('#call').hidden = false; $('#call b').textContent = t('{0} একসাথে খেলতে ডাকছে', c.name); play('pickup'); clearTimeout(callT); callT = setTimeout(quiet, 25000); }
  const quiet = () => { call = null; $('#call').hidden = true; };
  $('#cyes').onclick = () => { const c = call; quiet(); play('ui'); if (c) act(() => net.join(c.room), () => t('রুমে ঢুকেছ')); }; $('#cno').onclick = () => { quiet(); play('ui'); };
  /** the three places beside me */
  function mates(bots) { const r = net.room, others = r ? r.people.filter(p => p.id !== net.id) : [], free = t(r ? 'বন্ধু ডাকো' : 'খালি'); return [0, 1, 2].map(i => { const p = others[i]; if (p) return `<button class="man${p.on ? '' : ' off'}"><img src="${ctx.face(p.char)}" alt="">${p.id === r.host ? '<svg class="star" viewBox="0 0 24 24"><path d="m12 2 3 7 7 .6-5.300 4.700 1.600 7.200L12 17.700 5.700 21.500l1.600-7.200L2 9.600 9 9z"/></svg>' : '<span></span>'}<i>${esc(p.name)}</i></button>`; return ctx.mode === 'squad' ? `<button><img src="${ctx.face(bots[i].id)}" alt="">${PLUS}<i>${bots[i].text}</i></button>` : `<button><span class="none"></span>${PLUS}<i>${free}</i></button>`; }).join(''); }
  /** what the start button says: { text, off } */
  function start() { const r = net.room; if (!r) return { text: t('খেলা শুরু') }; const mine = r.state === 'play' && r.cast.people.find(p => p.id === net.id); if (r.state === 'play') return mine && ctx.canReturn() ? { text: t('ম্যাচে ফেরো') } : { text: t('ওরা খেলছে'), off: true }; return net.boss ? { text: t('খেলা শুরু') } : { text: t('হোস্ট শুরু করবে'), off: true }; }
  return { show, lists, ring, quiet, mates, start, close() { open = false; }, get ringing() { return !!call; } };
}
