/** The way into the game: studio logo, cover with a loading bar, account, notice, daily gift. */
import { t } from './lang.js'; import { guest, gift, takeGift, GIFTS } from './profile.js'; import { today, prize, PIC } from './lobby.js';
const $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms)), click = s => new Promise(r => { $(s).onclick = r; });
const born = performance.now();

/** as soon as the script runs: the cover comes up behind the studio logo */
export function curtain(cover, version) { const i = $('#cover'); i.onload = () => i.classList.add('on'); i.src = cover; $('#ver').textContent = version; setTimeout(() => $('#studio').classList.add('off'), Math.max(0, 1900 - (performance.now() - born))); }

/** after loading. ctx: { save, keep, play(name) } ; resolves when the player stands in the lobby */
export async function enter(ctx) {
  const { save, keep, play } = ctx;
  await wait(Math.max(0, 2300 - (performance.now() - born))); $('#load').classList.add('ready'); $('#loading').hidden = true;
  if (save.acc) { $('#tap').hidden = false; await click('#tap'); $('#tap').hidden = true; } else await signIn(ctx);
  play('skill'); $('#load').classList.add('in'); await wait(760); $('#notice').hidden = false; $('#load').hidden = true; await click('#nok'); play('ui'); $('#notice').hidden = true;
  if (!gift(save.p, today()).taken) openGift(save, keep, play);
}
function signIn({ save, keep, play, net, why, back }) {
  return new Promise(done => {
    const say = s => { $('#loginmsg').textContent = s; }, done_ = () => { removeEventListener('login', came); $('#login').hidden = true; done(); }, came = e => { say(t('একাউন্ট আনা হচ্ছে')); net.login(e.detail).then(done_, err => say(why(err))); };
    const by = (way, name) => async () => { play('ui'); try { if (!net.ways.length) await net.site(); if (!net.ways.includes(way)) return say(t('{0} দিয়ে ঢোকা এখনো চালু হয়নি। আপাতত গেস্ট দিয়ে খেলো।', name)); say(t('ব্রাউজারে লগইন করো, তারপর গেমে ফেরো')); location.href = await net.loginPage(way, back); } catch (e) { say(why(e)); } }; addEventListener('login', came);
    $('#login').hidden = false; $('#w-facebook').onclick = by('facebook', 'Facebook'); $('#w-google').onclick = by('google', 'Gmail');
    $('#w-guest').onclick = () => { play('ui'); say(''); $('#ways').hidden = true; $('#newacc').hidden = false; $('#gname').value = save.p.name; $('#gname').focus(); }; $('#gback').onclick = () => { say(''); $('#ways').hidden = false; $('#newacc').hidden = true; };
    $('#w-code').onclick = () => { play('ui'); say(''); $('#ways').hidden = true; $('#oldacc').hidden = false; $('#gcode').focus(); }; $('#cback').onclick = () => { say(''); $('#ways').hidden = false; $('#oldacc').hidden = true; };
    $('#oldacc').onsubmit = e => { e.preventDefault(); play('ui'); if (!$('#gcode').value.trim()) return say(t('আগে কোডটা লেখো')); say(t('একাউন্ট আনা হচ্ছে')); $('#cok').disabled = true; net.bring($('#gcode').value).then(() => { $('#gcode').blur(); done_(); }, err => say(why(err))).finally(() => { $('#cok').disabled = false; }); };
    $('#newacc').onsubmit = e => { e.preventDefault(); const a = guest($('#gname').value, today()); if (!a) return say(t('আগে একটা নাম লেখো')); play('ui'); save.acc = a; save.p.name = a.name; keep(); $('#gname').blur(); done_(); };
  });
}
/** seven presents for seven days */
export function openGift(save, keep, play, changed = () => {}) {
  const g = gift(save.p, today()), box = $('#gift'); box.hidden = false; $('#days').innerHTML = GIFTS.map((w, i) => `<div class="day${i < g.n || (i === g.n && g.taken) ? ' got' : i === g.n ? ' now' : ''}">${t('দিন {0}', i + 1)}${w.gems ? PIC.gem : PIC.coin}<b>${prize(w)}</b></div>`).join('');
  $('#gtake').disabled = g.taken; $('#gtake').textContent = t(g.taken ? 'আজকেরটা নিয়েছ, কাল এসো' : 'উপহার নাও'); $('#gclose').onclick = () => { box.hidden = true; play('ui'); changed(); };
  $('#gtake').onclick = () => { if (!takeGift(save.p, today())) return; keep(); play('pickup'); openGift(save, keep, play, changed); dispatchEvent(new Event('purse')); };
}
