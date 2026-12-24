export const MAX_HP = 200;
/** rad: half-angle of the shot cone; range: full damage up to here, then it falls to half */
export const WEAPONS = {
  fist: { name: 'হাত', dmg: 22, rpm: 110, mag: Infinity, reload: 0, range: 1.9, spread: 0, pellets: 1, head: 1, kick: 0, melee: true },
  ar: { name: 'শার্দূল AR', dmg: 30, rpm: 580, mag: 30, reload: 2.1, range: 70, spread: 0.02, pellets: 1, head: 2, kick: 0.0075, auto: true },
  smg: { name: 'চিতা SMG', dmg: 22, rpm: 950, mag: 32, reload: 1.7, range: 22, spread: 0.032, pellets: 1, head: 1.8, kick: 0.005, auto: true },
  sg: { name: 'বজ্র শটগান', dmg: 19, rpm: 75, mag: 5, reload: 2.6, range: 11, spread: 0.055, pellets: 9, head: 1.4, kick: 0.035 },
  dm: { name: 'বাজপাখি DMR', dmg: 64, rpm: 190, mag: 12, reload: 2.4, range: 130, spread: 0.018, pellets: 1, head: 2.1, kick: 0.02 },
  sr: { name: 'ধনু স্নাইপার', dmg: 135, rpm: 42, mag: 5, reload: 3, range: 220, spread: 0.035, pellets: 1, head: 2.2, kick: 0.045, scope: true },
  /** only from an airdrop */
  lmg: { name: 'মহিষ LMG', dmg: 33, rpm: 660, mag: 80, reload: 4.2, range: 85, spread: 0.026, pellets: 1, head: 1.9, kick: 0.0085, auto: true },
};
export const CHARS = {
  rudra: { name: 'রুদ্র', role: 'রাশার', skill: 'ঝড়ের গতি', desc: '৫ সেকেন্ড অনেক দ্রুত দৌড়', time: 5, cd: 40, color: 0x3ddc5a },
  maya: { name: 'মায়া', role: 'সাপোর্ট', skill: 'প্রাণশক্তি', desc: '৬ সেকেন্ডে ৬০ HP ফেরত', time: 6, cd: 50, color: 0xff5f9e },
  eagle: { name: 'ঈগল', role: 'স্নাইপার', skill: 'শিকারির চোখ', desc: '৬০ মিটারের শত্রু ৬ সেকেন্ড দেখা যায়', time: 6, cd: 45, color: 0xffb52e },
  bagha: { name: 'বাঘা', role: 'IGL', skill: 'বাঘের ঢাল', desc: '৬ সেকেন্ডের ঢাল ৮০ ড্যামেজ আটকায়', time: 6, cd: 45, color: 0x4aa8ff },
  shuvro: { photo: true, name: 'শুভ্র', role: 'শুটার', skill: 'স্থির হাত', desc: '৬ সেকেন্ড গুলি প্রায় সোজা যায়', time: 6, cd: 45, color: 0xf2f4f7 },
  neel: { photo: true, name: 'নীল', role: 'ফ্ল্যাঙ্কার', skill: 'বিদ্যুৎ রিলোড', desc: '৮ সেকেন্ড তিন গুণ দ্রুত রিলোড', time: 8, cd: 45, color: 0x2f6bff },
};
export const ITEMS = {
  ar: 'শার্দূল AR', smg: 'চিতা SMG', sg: 'বজ্র শটগান', dm: 'বাজপাখি DMR', sr: 'ধনু স্নাইপার', lmg: 'মহিষ LMG', ammo: 'গুলি', med: 'মেডকিট', vest: 'ভেস্ট', wall: 'কভার দেয়াল',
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
