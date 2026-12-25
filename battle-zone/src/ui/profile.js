/** the player's own page: level, coins, daily missions and gun skins. Plain data, saved on this device. */
export const MISSIONS = [
  { id: 'kills', of: 'kills', need: 5, coins: 150, name: '{0} টা কিল করো' }, { id: 'plays', of: 'plays', need: 3, coins: 100, name: '{0} টা ম্যাচ খেলো' },
  { id: 'dealt', of: 'dealt', need: 1000, coins: 150, name: 'মোট {0} ড্যামেজ দাও' }, { id: 'wins', of: 'wins', need: 1, coins: 300, name: '{0} বার জেতো' },
];
export const SKINS = [
  { id: 'std', name: 'সাধারণ', price: 0, look: 'linear-gradient(110deg,#23262a 55%,#7a4a26 56%)' }, { id: 'bagh', name: 'বাঘের ডোরা', price: 600, look: 'repeating-linear-gradient(105deg,#e8821e 0 9px,#17120e 10px 15px)' },
  { id: 'padma', name: 'পদ্মার ঢেউ', price: 900, look: 'linear-gradient(110deg,#0a2a4a,#16a0b8 60%,#dff6f0)' }, { id: 'agun', name: 'আগুন', price: 1500, look: 'linear-gradient(110deg,#2a0806,#d8301a 45%,#ffc02a)' },
];
export const fresh = day => ({ name: '', xp: 0, coins: 0, gems: 0, rp: 0, best: 0, top: 0, owned: ['std'], skin: 'std', day, count: {}, paid: [], hist: [], guns: {}, pass: [], mail: [], login: { day: '', n: 0 } });
export function levelOf(xp) { const f = Math.sqrt(xp / 120), level = Math.floor(f) + 1, a = (level - 1) ** 2 * 120, b = level ** 2 * 120; return { level, part: (xp - a) / (b - a) }; }
export function reward(g) { if (g.mode !== 'br') return { xp: 0, coins: 0 }; const top = Math.max(0, 11 - g.place) * 6; return { xp: Math.round(30 + top + g.kills * 25 + g.dealt / 20 + (g.win ? 120 : 0)), coins: Math.round(20 + top / 2 + g.kills * 12 + (g.win ? 80 : 0)) }; }
export function newDay(p, day) { if (p.day !== day) { p.day = day; p.count = {}; p.paid = []; } }
/** g: { win, kills, dealt, place (counted in people), shown (the place on the screen), squad, time, mode, guns: { gun: kills } } */
export function finishMatch(p, g, day) { newDay(p, day); const r = reward(g); p.xp += r.xp; p.coins += r.coins; if (g.mode === 'br') for (const [k, v] of [['kills', g.kills], ['plays', 1], ['dealt', Math.round(g.dealt)], ['wins', g.win ? 1 : 0]]) p.count[k] = (p.count[k] || 0) + v; if (g.mode === 'br') { r.rp = rankGain(g); p.rp = Math.max(0, p.rp + r.rp); p.best = Math.max(p.best, p.rp); p.top = Math.max(p.top, g.kills); for (const k in g.guns) p.guns[k] = (p.guns[k] || 0) + g.guns[k]; p.hist.unshift({ day, squad: !!g.squad, win: g.win, place: g.shown || g.place, kills: g.kills, dealt: Math.round(g.dealt), time: Math.round(g.time) }); p.hist.length = Math.min(20, p.hist.length); } return r; }
export function claim(p, id) { const m = MISSIONS.find(m => m.id === id); if (!m || p.paid.includes(id) || (p.count[m.of] || 0) < m.need) return false; p.paid.push(id); p.coins += m.coins; return true; }
/** buy a skin, or put on one that is already owned */
export function buy(p, id) { const s = SKINS.find(s => s.id === id); if (!s) return false; if (!p.owned.includes(id)) { if (p.coins < s.price) return false; p.coins -= s.price; p.owned.push(id); } p.skin = id; return true; }

/** a guest account, made on this device; the server is told of it later (src/net/online.js) */
export function guest(name, day, rnd = Math.random) { const n = name.replace(/<[^>]*>|[<>&"]/g, '').trim().replace(/\s+/g, ' ').slice(0, 14).trim(); return n ? { kind: 'guest', name: n, id: String(1e9 + Math.floor(rnd() * 9e9)).slice(0, 10), since: day } : null; }

export const RANKS = [{ name: 'ব্রোঞ্জ', at: 0, c: '#c98a58' }, { name: 'সিলভার', at: 200, c: '#cfd8dc' }, { name: 'গোল্ড', at: 500, c: '#ffc94a' }, { name: 'প্লাটিনাম', at: 950, c: '#7fe3d6' }, { name: 'ডায়মন্ড', at: 1550, c: '#8fb4ff' }, { name: 'কিংবদন্তি', at: 2400, c: '#ff6a4a' }];
export function rankOf(rp) { let i = RANKS.length - 1; while (RANKS[i].at > rp) i--; const a = RANKS[i], b = RANKS[i + 1]; return { ...a, i, next: b?.at ?? null, part: b ? (rp - a.at) / (b.at - a.at) : 1 }; }
export const rankGain = g => (g.win ? 45 : g.place <= 3 ? 25 : g.place <= 5 ? 10 : g.place <= 7 ? -4 : -14) + Math.min(10, g.kills) * 4;

/** a present for every day in a row; after the seventh it starts again */
export const GIFTS = [{ coins: 100 }, { coins: 150 }, { gems: 10 }, { coins: 250 }, { gems: 15 }, { coins: 400 }, { coins: 300, gems: 40 }];
const give = (p, g) => { p.coins += g.coins || 0; p.gems += g.gems || 0; if (g.skin && !p.owned.includes(g.skin)) p.owned.push(g.skin); return g; };
const dayNo = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
export function gift(p, day) { const gap = p.login.day ? dayNo(day) - dayNo(p.login.day) : 99; return { taken: gap <= 0, n: gap <= 0 ? (p.login.n + GIFTS.length - 1) % GIFTS.length : gap === 1 ? p.login.n % GIFTS.length : 0 }; }
export function takeGift(p, day) { const g = gift(p, day); if (g.taken) return null; p.login = { day, n: g.n + 1 }; return give(p, GIFTS[g.n]); }

/** the lucky wheel: only gems earned by playing, never money. `odds` in percent, and they are shown to the player */
export const SPIN = 10, PRIZES = [{ coins: 60, odds: 34 }, { coins: 120, odds: 26 }, { gems: 5, odds: 17 }, { coins: 300, odds: 12 }, { gems: 25, odds: 6 }, { skin: 'padma', coins: 0, odds: 3 }, { skin: 'agun', coins: 0, odds: 2 }];
/** `r` 0..1 says where the wheel stops; a skin that is owned already pays 400 coins */
export function spin(p, r) { if (p.gems < SPIN) return null; p.gems -= SPIN; let q = r * 100, w = PRIZES[0]; for (const x of PRIZES) { w = x; if ((q -= x.odds) < 0) break; } if (w.skin && p.owned.includes(w.skin)) p.coins += 400; else give(p, w); return w; }

/** the season pass: free for everybody, a step for every PASS_XP */
export const PASS_XP = 220, PASS = [{ coins: 100 }, { gems: 10 }, { coins: 150 }, { coins: 150 }, { gems: 20 }, { coins: 200 }, { coins: 200 }, { gems: 20 }, { coins: 300 }, { skin: 'bagh' }, { gems: 30 }, { coins: 400 }, { coins: 400 }, { gems: 40 }, { coins: 1000, gems: 50 }];
export function passOf(p) { const level = Math.min(PASS.length, Math.floor(p.xp / PASS_XP)); return { level, part: level === PASS.length ? 1 : (p.xp % PASS_XP) / PASS_XP }; }
export function takePass(p, i) { if (i < 1 || i > passOf(p).level || p.pass.includes(i)) return false; p.pass.push(i); give(p, PASS[i - 1]); return true; }

export const MAIL = [
  { id: 'v120', from: 'Final Rush দল', name: 'বন্ধুদের সাথে অনলাইনে খেলো', text: 'বন্ধুর UID দিয়ে যোগ করো, অথবা রুমের কোড বলে দাও। চারজন মিলে এক দলে, অথবা একে অন্যের বিরুদ্ধে খেলা যায়। ঘোরাঘুরি আর ট্রেনিং এখনো একা খেলার জন্য।', coins: 100 },
  { id: 'v110', from: 'Final Rush দল', name: 'পুরো জেলা এখন আসলের মতো', text: 'দোকানের ভেতরে আসল তাক আর মালপত্র, নতুন গাছ, ঘাস আর আকাশ, লাল-সাদা রাস্তার কিনারা, পুরনো লাল দালান, স্মৃতিস্তম্ভ, নদীতে নৌকা আর বেঞ্চে বসা মানুষ। গাড়ি চালানোর নতুন বাটন এসেছে: বামে ডান-বাম, ডানে গতি আর ব্রেক। ব্রিজের দেওয়াল এখন গাড়ি আটকায়।', coins: 100 },
  { id: 'v100', from: 'Final Rush দল', name: 'রাস্তায় রিকশা, অটো আর মানুষ', text: 'ঘোরাঘুরি মোডে এখন রাস্তায় রিকশা আর অটো চলে, মানুষ হাঁটে। কাছে গেলে তারা থামে বা সরে যায়, গাড়ি এলে পাশে লাফ দেয়।', coins: 80 },
  { id: 'v091', from: 'Final Rush দল', name: 'গ্রামের নাম চলে এসেছে', text: 'ঘোরাঘুরি মোডের ম্যাপে এখন প্রায় দুই হাজার জায়গা আর গ্রামের নাম আছে। ম্যাপের ওপরে নাম লিখে গ্রাম খোঁজো। গ্রামের রাস্তার পাশে নাম লেখা সাইনবোর্ডও দেখবে।', coins: 50 },
  { id: 'v090', from: 'Final Rush দল', name: 'পুরো ময়মনসিংহ জেলা ঘুরে দেখো', text: 'মোড থেকে ঘোরাঘুরি বেছে নাও। আসল মাপে পুরো জেলা, ১৩টা থানা, ১৪ লাখ বাড়ি আর সব বড় রাস্তা। কোনো মারামারি নেই। ম্যাপে চাপ দিয়ে যেকোনো থানায় যাও, আর বাটন চেপে গাড়ি ডাকো।', coins: 50 },
  { id: 'v088', from: 'Final Rush দল', name: 'আসল রিলোড আর গুলির আওয়াজ', text: 'রিলোডের সময় ম্যাগাজিন খুলে বের হয়, কোমর থেকে নতুনটা এনে লাগায়, তারপর বোল্ট টানে। শটগানে একটা একটা করে গুলি ঢোকে। প্রতিটা গানের আওয়াজ এখন আসল গুলির রেকর্ডিং থেকে।', coins: 30 },
  { id: 'v087', from: 'Final Rush দল', name: 'এগারোটা আসল গান', text: 'AK47, M4A1, M14, M7, UMP, MP5, SKORP, MP40, M1887, M10 আর M590 এসেছে, প্রতিটার আওয়াজ আলাদা। পুরনো গানগুলো আর নেই। M7-এ স্কোপ আছে, এয়ারড্রপে সবসময় পাবে।', coins: 300 },
  { id: 'v086', from: 'Final Rush দল', name: 'সাঁতার আর ঘরের আসবাব', text: 'গভীর পানিতে এখন সাঁতার কাটা যায়: এক হাতের পর আরেক হাত, পানির ছিটা আর ঢেউ। ঘরে খাট, সোফা, আলমারি, টিভি, ফ্যান, দোকানে মাল আর কারখানায় মেশিন বসেছে, সব আসল জিনিসের মতো।', coins: 300 },
  { id: 'v085', from: 'Final Rush দল', name: 'আসল মাটি, গাছ আর দেয়াল', text: 'শুয়ে পড়লে পা এখন সোজা মাটিতে থাকে, দুই হাত বন্দুক ঠিকমতো ধরে। মাটি, দেয়াল, কাঠ আর পাতা আসল ছবি থেকে। রাইফেলে এইম করলে স্কোপ আর ঝিকমিক করে না।', coins: 300 },
  { id: 'v084', from: 'Final Rush দল', name: 'সোজা পা আর নতুন হাত', text: 'দাঁড়ালে দুই পা এখন সোজা আর সমান, কাঁধের সমান ফাঁক। নীলর হাতে আলাদা আঙুল, শুভ্রর হাতে পরিষ্কার চামড়ার গ্লাভস।', coins: 300 },
  { id: 'v083', from: 'Final Rush দল', name: 'ফ্রি লুক আর নতুন লাফ', text: 'ম্যাচেও নীল আর শুভ্রর মুখ, চুল আর কোট এখন লবির মতো। দাঁড়িয়ে স্ক্রিন ঘোরালে ক্যামেরা চারপাশে ঘোরে, ক্যারেক্টার ঘোরে না। লাফও নতুন।', coins: 300 },
  { id: 'v082', from: 'Final Rush দল', name: 'ঘুরিয়ে দেখো', text: 'লবিতে নীল আর শুভ্র এখন সব দিক থেকে আসল ছবি: আঙুল দিয়ে পুরোটা ঘুরিয়ে দেখো। আগের চার ক্যারেক্টার বাদ, এখন শুধু এই দুজন।', coins: 300 },
  { id: 'v081', from: 'Final Rush দল', name: 'নতুন দৌড়', text: 'এবার দৌড় একদম আসল মানুষের মতো: শরীর সামনে হেলে, পা ভাঁজ হয়ে সোজা আসে, হাত তাল মিলিয়ে চলে। নীল আর শুভ্রর শরীরের মাপও ঠিক হয়েছে।', coins: 300 },
  { id: 'v08', from: 'Final Rush দল', name: 'শুভ্র আর নীল এসে গেছে', text: 'দুজন নতুন যোদ্ধা এসেছে: সাদা কোটের শুভ্র আর নীল চুলের নীল। দৌড়ে শরীর এখন সোজা থাকে, শ্বাস নেয়, আর খালি হাতে বন্দুক পিঠে ঝোলে।', coins: 300 },
  { id: 'v07', from: 'Final Rush দল', name: 'নতুন আপডেট ০.৭', text: 'হাঁটা আর দৌড় নতুন করে বানানো, হাত আর শরীরে ঢোকে না। জানালার সামনে লাফ চাপলে ঘরে ঢোকা যায়। বাটন, গাড়ি আর স্কোপও নতুন।', coins: 300 },
  { id: 'v06', from: 'Final Rush দল', name: 'ময়মনসিংহ শহর খুলে গেছে', text: 'নতুন বড় ম্যাপ এসেছে: ব্রহ্মপুত্র নদ, দুটো সেতু, রেলস্টেশন, বাজার, জমিদারবাড়ি আর শালবন। গুলি করলে গাছের পাখিও উড়ে যায়।', coins: 300 },
  { id: 'welcome', from: 'Final Rush দল', name: 'স্বাগতম!', text: 'ফাইনাল রাশে এসেছ, খুব খুশি হলাম। শুরুর জন্য একটা উপহার নাও।', coins: 300, gems: 30 },
  { id: 'v05', from: 'Final Rush দল', name: 'নতুন আপডেট ০.৫', text: 'হাঁটা, দৌড়, বসা, শোয়া সব নতুন। পাঁচ রকম গাড়ি এসেছে: জিপ, পিকআপ, স্পোর্টস কার, বাইক আর উভচর গাড়ি। লবিও নতুন।', coins: 200 },
];
export function takeMail(p, id) { const m = MAIL.find(m => m.id === id); if (!m || p.mail.includes(id)) return false; p.mail.push(id); give(p, m); return true; }
