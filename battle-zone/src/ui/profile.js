/** the player's own page: level, coins, daily missions and gun skins. Plain data, saved on this device. */
export const MISSIONS = [
  { id: 'kills', of: 'kills', need: 5, coins: 150, name: '{0} টা কিল করো' }, { id: 'plays', of: 'plays', need: 3, coins: 100, name: '{0} টা ম্যাচ খেলো' },
  { id: 'dealt', of: 'dealt', need: 1000, coins: 150, name: 'মোট {0} ড্যামেজ দাও' }, { id: 'wins', of: 'wins', need: 1, coins: 300, name: '{0} বার জেতো' },
];
export const SKINS = [
  { id: 'std', name: 'সাধারণ', price: 0, look: 'linear-gradient(110deg,#23262a 55%,#7a4a26 56%)' }, { id: 'bagh', name: 'বাঘের ডোরা', price: 600, look: 'repeating-linear-gradient(105deg,#e8821e 0 9px,#17120e 10px 15px)' },
  { id: 'padma', name: 'পদ্মার ঢেউ', price: 900, look: 'linear-gradient(110deg,#0a2a4a,#16a0b8 60%,#dff6f0)' }, { id: 'agun', name: 'আগুন', price: 1500, look: 'linear-gradient(110deg,#2a0806,#d8301a 45%,#ffc02a)' },
];
export const fresh = day => ({ name: '', xp: 0, coins: 0, owned: ['std'], skin: 'std', day, count: {}, paid: [] });
export function levelOf(xp) { const f = Math.sqrt(xp / 120), level = Math.floor(f) + 1, a = (level - 1) ** 2 * 120, b = level ** 2 * 120; return { level, part: (xp - a) / (b - a) }; }
export function reward(g) { if (g.mode !== 'br') return { xp: 0, coins: 0 }; const top = Math.max(0, 11 - g.place) * 6; return { xp: Math.round(30 + top + g.kills * 25 + g.dealt / 20 + (g.win ? 120 : 0)), coins: Math.round(20 + top / 2 + g.kills * 12 + (g.win ? 80 : 0)) }; }
export function newDay(p, day) { if (p.day !== day) { p.day = day; p.count = {}; p.paid = []; } }
export function finishMatch(p, g, day) { newDay(p, day); const r = reward(g); p.xp += r.xp; p.coins += r.coins; if (g.mode === 'br') for (const [k, v] of [['kills', g.kills], ['plays', 1], ['dealt', Math.round(g.dealt)], ['wins', g.win ? 1 : 0]]) p.count[k] = (p.count[k] || 0) + v; return r; }
export function claim(p, id) { const m = MISSIONS.find(m => m.id === id); if (!m || p.paid.includes(id) || (p.count[m.of] || 0) < m.need) return false; p.paid.push(id); p.coins += m.coins; return true; }
/** buy a skin, or put on one that is already owned */
export function buy(p, id) { const s = SKINS.find(s => s.id === id); if (!s) return false; if (!p.owned.includes(id)) { if (p.coins < s.price) return false; p.coins -= s.price; p.owned.push(id); } p.skin = id; return true; }
