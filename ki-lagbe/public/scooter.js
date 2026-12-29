// নিজেদের আঁকা ছবি। বাক্সের গায়ে দোকানের নাম
const parse = s => document.importNode(new DOMParser().parseFromString(s, 'image/svg+xml').documentElement, true);
const wheel = x => `<g class="wheel"><circle cx="${x}" cy="196" r="25" fill="#14211b"/><circle cx="${x}" cy="196" r="13" fill="#dfe9e3"/><path d="M${x} 184v24M${x - 12} 196h24" stroke="#7b8c83" stroke-width="3"/><circle cx="${x}" cy="196" r="4" fill="#14211b"/></g>`;
export const scooter = () => parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 0 330 232" class="scooter" aria-hidden="true">
<ellipse cx="164" cy="222" rx="128" ry="6" fill="#000" opacity=".14"/>
<g class="wind" stroke="#7ed3a0" stroke-width="5" stroke-linecap="round"><path d="M-8 84h30"/><path d="M-12 118h40"/><path d="M-6 152h30"/></g>
<g class="ride">
<path d="M234 92l20 100" stroke="#9db0a6" stroke-width="9" stroke-linecap="round"/>
<path d="M44 184c-4-36 18-52 52-52h50c16 0 20 14 24 32h34c8 0 10-6 12-16l12-64 17 3c1 34 7 60 22 84l-13 11c-14-2-24 4-28 12H122a40 40 0 0 0-78-10Z" fill="#2fa866"/>
<path d="M58 166c4-14 16-21 34-21h48" fill="none" stroke="#a9e6c2" stroke-width="5" stroke-linecap="round"/>
<path d="M221 186a34 34 0 0 1 66-6l-10 3a26 26 0 0 0-44 3Z" fill="#7ed3a0"/>
<rect x="104" y="121" width="66" height="14" rx="7" fill="#14211b"/>
<path d="M138 122c18-2 40-2 50 6 6 6 2 22 0 36" fill="none" stroke="#1f3a5f" stroke-width="19" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M180 162h20a8 8 0 0 1 8 8h-28z" fill="#fff"/>
<path d="M124 124c-2-30 6-62 32-62 18 0 24 14 21 32l-7 30Z" fill="#ffb300"/>
<path d="M160 78c6 16 14 24 26 24 12 0 22-8 34-20" fill="none" stroke="#e59a00" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="222" cy="81" r="7" fill="#c98a5e"/>
<path d="M214 74l22 14" stroke="#14211b" stroke-width="7" stroke-linecap="round"/><circle cx="243" cy="103" r="9" fill="#fff3c4"/>
<path d="M156 52h18v16h-18z" fill="#b87a50"/><circle cx="170" cy="41" r="18" fill="#c98a5e"/><circle cx="180" cy="46" r="2.200" fill="#14211b"/><path d="M176 53c2 1 5 1 7-1" fill="none" stroke="#14211b" stroke-width="2.400" stroke-linecap="round"/>
<path d="M145 42a25 25 0 0 1 49-7l3 1a3 3 0 0 1-1 5h-32c-3 8-9 11-15 10-3-2-4-5-4-9Z" fill="#fff"/><path d="M153 25a25 25 0 0 1 32-4" fill="none" stroke="#2fa866" stroke-width="6" stroke-linecap="round"/>
<rect x="8" y="44" width="106" height="82" rx="12" fill="#fff"/><path d="M8 56a12 12 0 0 1 12-12h82a12 12 0 0 1 12 12v8H8z" fill="#ffb300"/>
<text x="61" y="102" text-anchor="middle" font-size="22" font-weight="800" fill="#0b5d3b" class="boxname">কি লাগবে</text>
<rect x="42" y="126" width="48" height="8" fill="#14211b"/>
</g>${wheel(83)}${wheel(254)}</svg>`);
const I = { home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', bag: 'M8 9V7a4 4 0 0 1 8 0v2M5 9h14l1 11H4z', list: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6', pin: 'M12 21s7-6.200 7-11a7 7 0 0 0-14 0c0 4.800 7 11 7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', find: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500' };
export const icon = n => parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${I[n]}"/></svg>`);
export const tick = () => parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" class="tick" aria-hidden="true" fill="none" stroke="#ffb300" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><circle cx="50" cy="50" r="44" pathLength="1"/><path d="M30 52l14 14 27-30" pathLength="1"/></svg>`);
// দোকানের নাম ছাপা ব্যাগ, দুই ভাগে আঁকা: জিনিস পেছন আর সামনের মাঝখান দিয়ে ভেতরে ঢোকে
const BACK = '<path d="M40 44V30a20 20 0 0 1 40 0v14" fill="none" stroke="#0b5d3b" stroke-width="7" stroke-linecap="round"/><path d="M15 40h90l3 16H12z" fill="#063b25"/>';
const FRONT = '<path d="M12 50h96l6 68a10 10 0 0 1-10 11H16a10 10 0 0 1-10-11z" fill="#0b5d3b"/><path d="M12 50h96l.700 8H11.300z" fill="#2fa866"/><text x="60" y="96" text-anchor="middle" font-size="22" font-weight="800" fill="#fff" class="boxname">কি লাগবে</text><circle cx="60" cy="113" r="4.500" fill="#ffb300"/>';
const bag = (c, s) => parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 132" class="${c}" aria-hidden="true">${s}</svg>`);
export const bagBack = () => bag('b-back', BACK), bagFront = () => bag('b-front', FRONT), bagFull = () => bag('b-full', BACK + FRONT);
