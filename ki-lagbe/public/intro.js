// ঢোকার সময়ের পর্দা: স্কুটার আসে, লগইন হয়, তারপর সবুজটা ছোট হয়ে হোমের ব্যানারে বসে যায়
import { h, field, act } from './common.js';
import { normPhone } from './logic.js';
import { scooter } from './scooter.js';
import { toChrome } from './install.js';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));
const move = (el, frames, ms, opt = {}) => el.animate(frames, { duration: calm ? 1 : ms, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both', ...opt }).finished.catch(() => {});

export async function intro({ profile, save, ready }) {
  const ride = h('div', { class: 'i-ride' }, scooter()), title = h('p', { class: 'i-title' }), small = h('p', { class: 'i-small' });
  const green = h('div', { class: 'i-green' }), box = h('div', { class: 'i-stage' }, ride, small, title);
  const el = h('div', { id: 'intro', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'কি লাগবে' }, green, box);
  const under = ['.top', '#main', '#foot', '#bar', '#nav'].map(s => document.querySelector(s));
  under.forEach(x => { x.inert = true; });
  document.body.append(el); document.body.classList.add('locked');
  // জায়গা বদলালে স্কুটার আগের জায়গা থেকে গড়িয়ে নতুন জায়গায় যায়
  const shift = async (change, ms = 650) => {
    const a = ride.getBoundingClientRect(); change(); const b = ride.getBoundingClientRect();
    await move(ride, [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width})` }, { transform: 'none' }], ms);
  };
  const say = (s, t) => { small.textContent = s; title.textContent = t; return move(title, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% -5% -20% 0)' }], 550); };
  try {
    if (!profile) {
      move(ride, [{ transform: 'translateX(-100vw)' }, { transform: 'none' }], 800);
      await wait(550); say('', 'কি লাগবে'); await wait(1150);
      await move(green, [{ clipPath: 'circle(0% at 50% 40%)' }, { clipPath: 'circle(150% at 50% 40%)' }], 550, { easing: 'ease-in' });
      el.classList.add('on-green');
      profile = await login(el, shift, save);
    } else {
      el.classList.add('on-green');
      move(ride, [{ transform: 'translateX(-100vw)' }, { transform: 'none' }], 700);
      await wait(250);
    }
    if (profile.name) { await say('স্বাগতম', profile.name); await wait(650); }
    await Promise.race([ready, wait(6000)]);
    const card = document.querySelector('.banner'), r = card?.getBoundingClientRect(), art = card?.querySelector('.scooter')?.getBoundingClientRect();
    if (r && art && r.top >= 0 && r.bottom <= innerHeight + r.height && !calm) {
      const s = ride.getBoundingClientRect();
      el.classList.add('open'); small.textContent = title.textContent = '';
      await Promise.all([
        move(green, [{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 20px)` }], 700),
        move(ride, [{ transform: 'none' }, { transform: `translate(${art.left - s.left}px,${art.top - s.top}px) scale(${art.width / s.width})` }], 700),
      ]);
    } else await move(el, [{ opacity: 1 }, { opacity: 0 }], 250);
  } finally {
    el.remove(); document.body.classList.remove('locked'); under.forEach(x => { x.inert = false; });
  }
}

function login(el, shift, save) {
  return new Promise(done => {
    const name = h('input', { required: true, maxlength: 60, autocomplete: 'name', placeholder: 'আপনার নাম' });
    const phone = h('input', { type: 'tel', required: true, maxlength: 18, autocomplete: 'tel', placeholder: '০১...' });
    const leave = async p => {
      const down = move(sheet, [{ transform: 'none' }, { transform: 'translateY(105%)' }], 350, { easing: 'ease-in' });
      await shift(() => el.classList.remove('form')); await down; sheet.remove(); hello.remove(); done(p);
    };
    const hello = h('p', { class: 'i-hello' }, 'ঘরে বসে বাজার,', h('br'), 'দরজায় ডেলিভারি।');
    const sheet = h('form', { class: 'i-sheet', onsubmit: act(async () => {
      const n = name.value.trim(), p = normPhone(phone.value);
      if (!n) throw new Error('আপনার নাম লিখুন');
      if (!p) throw new Error('মোবাইল নম্বর ১১ সংখ্যার হতে হবে, যেমন ০১৭...');
      document.querySelector('#toast').className = '';
      save({ name: n, phone: p }); await leave({ name: n });
    }) }, toChrome(), h('h1', {}, 'লগইন করুন'), field('নাম', name), field('মোবাইল নম্বর', phone),
      h('button', { type: 'submit', class: 'btn big' }, 'বাজারে ঢুকুন'),
      h('button', { type: 'button', class: 'link', onclick: act(async () => { save(null); await leave({}); }) }, 'লগইন ছাড়া দেখুন'),
      h('p', { class: 'hint' }, 'নাম আর নম্বর শুধু এই ফোনে থাকে। অর্ডার দিলে তখন দোকানে যায়।'));
    shift(() => { el.classList.add('form'); el.querySelector('.i-title').textContent = ''; el.append(hello, sheet); });
    move(sheet, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 600);
  });
}
