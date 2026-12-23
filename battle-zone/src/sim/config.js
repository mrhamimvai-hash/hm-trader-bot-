export const MAX_HP = 200;
/** rad: half-angle of the shot cone; range: full damage up to here, then it falls to half */
export const WEAPONS = {
  fist: { name: 'হাত', dmg: 22, rpm: 110, mag: Infinity, reload: 0, range: 1.9, spread: 0, pellets: 1, head: 1, kick: 0, melee: true },
  ar: { name: 'শার্দূল AR', dmg: 30, rpm: 580, mag: 30, reload: 2.1, range: 70, spread: 0.02, pellets: 1, head: 2, kick: 0.0075, auto: true },
  sg: { name: 'বজ্র শটগান', dmg: 19, rpm: 75, mag: 5, reload: 2.6, range: 11, spread: 0.055, pellets: 9, head: 1.4, kick: 0.035 },
  sr: { name: 'ধনু স্নাইপার', dmg: 135, rpm: 42, mag: 5, reload: 3, range: 220, spread: 0.035, pellets: 1, head: 2.2, kick: 0.045, scope: true },
};
export const CHARS = {
  rudra: { name: 'রুদ্র', role: 'রাশার', skill: 'ঝড়ের গতি', desc: '৫ সেকেন্ড অনেক দ্রুত দৌড়', time: 5, cd: 40, color: 0x3ddc5a },
  maya: { name: 'মায়া', role: 'সাপোর্ট', skill: 'প্রাণশক্তি', desc: '৬ সেকেন্ডে ৬০ HP ফেরত', time: 6, cd: 50, color: 0xff5f9e },
  eagle: { name: 'ঈগল', role: 'স্নাইপার', skill: 'শিকারির চোখ', desc: '৬০ মিটারের শত্রু ৬ সেকেন্ড দেখা যায়', time: 6, cd: 45, color: 0xffb52e },
  bagha: { name: 'বাঘা', role: 'IGL', skill: 'বাঘের ঢাল', desc: '৬ সেকেন্ডের ঢাল ৮০ ড্যামেজ আটকায়', time: 6, cd: 45, color: 0x4aa8ff },
};
export const ITEMS = {
  ar: 'শার্দূল AR', sg: 'বজ্র শটগান', sr: 'ধনু স্নাইপার', ammo: 'গুলি', med: 'মেডকিট', vest: 'ভেস্ট', wall: 'কভার দেয়াল',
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
