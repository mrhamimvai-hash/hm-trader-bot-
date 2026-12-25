export const MAX_HP = 200;
/** kind: ar, dm (single shots, far), sr (with a scope), smg, sg; rad: half-angle of the shot cone; range: full damage up to here, then it falls to half */
export const WEAPONS = {
  fist: { name: 'হাত', dmg: 22, rpm: 110, mag: Infinity, reload: 0, range: 1.9, spread: 0, pellets: 1, head: 1, kick: 0, melee: true },
  // long guns: ar and dm, and the M7 with its scope, the best one: always in an airdrop, seldom on the ground
  ak: { kind: 'ar', name: 'AK47', dmg: 33, rpm: 560, mag: 30, reload: 2.2, range: 72, spread: 0.023, pellets: 1, head: 2, kick: 0.0088, auto: true },
  m4: { kind: 'ar', name: 'M4A1', dmg: 28, rpm: 650, mag: 30, reload: 2, range: 68, spread: 0.018, pellets: 1, head: 2, kick: 0.0066, auto: true },
  m14: { kind: 'dm', name: 'M14', dmg: 62, rpm: 195, mag: 15, reload: 2.4, range: 130, spread: 0.018, pellets: 1, head: 2.1, kick: 0.02 },
  m7: { kind: 'sr', name: 'M7', dmg: 95, rpm: 100, mag: 20, reload: 2.8, range: 200, spread: 0.03, pellets: 1, head: 2.2, kick: 0.034, scope: true },
  ump: { kind: 'smg', name: 'UMP', dmg: 26, rpm: 720, mag: 25, reload: 1.8, range: 28, spread: 0.027, pellets: 1, head: 1.8, kick: 0.0056, auto: true },
  mp5: { kind: 'smg', name: 'MP5', dmg: 23, rpm: 850, mag: 30, reload: 1.7, range: 25, spread: 0.026, pellets: 1, head: 1.8, kick: 0.0047, auto: true },
  skorp: { kind: 'smg', name: 'SKORP', dmg: 20, rpm: 1050, mag: 24, reload: 1.4, range: 18, spread: 0.036, pellets: 1, head: 1.8, kick: 0.0046, auto: true },
  mp40: { kind: 'smg', name: 'MP40', dmg: 22, rpm: 950, mag: 32, reload: 1.9, range: 20, spread: 0.033, pellets: 1, head: 1.8, kick: 0.0054, auto: true },
  m1887: { kind: 'sg', name: 'M1887', dmg: 22, rpm: 85, mag: 2, reload: 1.8, range: 11, spread: 0.058, pellets: 9, head: 1.4, kick: 0.038 },
  m10: { kind: 'sg', name: 'M10', dmg: 13, rpm: 165, mag: 7, reload: 2.9, range: 13, spread: 0.055, pellets: 8, head: 1.4, kick: 0.024 },
  m590: { kind: 'sg', name: 'M590', dmg: 19, rpm: 75, mag: 6, reload: 2.7, range: 12, spread: 0.05, pellets: 9, head: 1.4, kick: 0.035 },
};
export const CHARS = {
  shuvro: { photo: true, name: 'শুভ্র', role: 'শুটার', skill: 'স্থির হাত', desc: '৬ সেকেন্ড গুলি প্রায় সোজা যায়', time: 6, cd: 45, color: 0xf2f4f7 },
  neel: { photo: true, name: 'নীল', role: 'ফ্ল্যাঙ্কার', skill: 'বিদ্যুৎ রিলোড', desc: '৮ সেকেন্ড তিন গুণ দ্রুত রিলোড', time: 8, cd: 45, color: 0x2f6bff },
};
export const ITEMS = {
  ...Object.fromEntries(Object.entries(WEAPONS).filter(([k]) => k !== 'fist').map(([k, w]) => [k, w.name])), ammo: 'গুলি', med: 'মেডকিট', vest: 'ভেস্ট', wall: 'কভার দেয়াল',
};
export const ZONES = [
  { r: 135, wait: 60, shrink: 40, dps: 2 },
  { r: 75, wait: 35, shrink: 30, dps: 4 },
  { r: 35, wait: 28, shrink: 25, dps: 7 },
  { r: 12, wait: 20, shrink: 20, dps: 10 },
  { r: 0.5, wait: 12, shrink: 20, dps: 16 },
];
export const BOT_NAMES = ['Shikari', 'Toofan', 'Nil Akash', 'Dada Bhai', 'Bijoy71', 'Kalo Bagh', 'Rongdhonu', 'Joddha', 'Pagla Raju', 'Meghna', 'Ustad', 'Badsha', 'Shonar Tori', 'Jhor', 'Lathial', 'Sundori', 'Tufan Mail', 'Rokto Joba', 'Chil', 'Bajra'];
export const HEAL_TIME = 3.5, HEAL_HP = 100, WALL_HP = 400, WALL_LIFE = 30;
