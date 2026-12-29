// হোমের উপরের ছবি: গ্রামের রাস্তা, ছনধরা বাজারের দোকান। আকাশ বাংলাদেশের সময় দেখে বদলায়
const parse = s => document.importNode(new DOMParser().parseFromString(s, 'image/svg+xml').documentElement, true);
export const dayPart = (now = Date.now()) => { const x = new Date(now + 21600000).getUTCHours(); return x >= 5 && x < 10 ? 'am' : x >= 10 && x < 16 ? 'noon' : x >= 16 && x < 18 ? 'eve' : 'night'; };
const leaf = (x, y, r, k) => `<path d="M${x} ${y}q${k * 13}-13 ${k * 27} ${r}q${-k * 14}-9 ${-k * 27} ${-r}z"/>`;
const palm = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="s-trunk" d="M-3 0q5-34 1-70h5q5 36 3 70z"/><g class="s-palm">${leaf(1, -70, 12, 1)}${leaf(1, -70, 12, -1)}${leaf(1, -72, -1, 1)}${leaf(1, -72, -1, -1)}${leaf(1, -70, 24, 1)}${leaf(1, -70, 24, -1)}<path d="M-2-70q3-18 8-24q0 14-4 24z"/></g></g>`;
// টিনের চালের ঘর
const house = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="s-wall" d="M4-26h52V0H4z"/><path class="s-tin" d="M-3-24L8-44h44l11 20z"/><path class="s-rib" d="M10-43L3-25M20-43l-4 18M30-43v18M40-43l4 18M50-43l7 18"/><path class="s-door" d="M24-18h12V0H24z"/><path class="s-lamp" d="M9-19h9v9H9zM43-19h9v9h-9z"/></g>`;
const awn = Array.from({ length: 6 }, (_, i) => `<path class="${i % 2 ? 's-a2' : 's-a1'}" d="M${i * 17}-60h17v15a8.500 8.500 0 0 1-17 0z"/>`).join('');
const fruit = (x, y, c) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`;
const basket = (x, c) => `${fruit(x + 6, -22, c)}${fruit(x + 15, -24, c)}${fruit(x + 24, -22, c)}<path class="s-cane" d="M${x}-20h30l-4 11h-22z"/>`;
const stall = `<g transform="translate(296 128)"><path class="s-post" d="M4-48h4V0H4zM94-48h4V0h-4z"/><path class="s-lamp" d="M8-44h86v24H8z"/>${basket(6, '#d8432c')}${basket(36, '#ffb300')}${basket(66, '#7cbf4b')}<path class="s-desk" d="M2-10h98V0H2z"/>${awn}<path class="s-sign" d="M12-80h78a4 4 0 0 1 4 4v16H8v-16a4 4 0 0 1 4-4z"/><text x="51" y="-65" text-anchor="middle" font-size="13" font-weight="800" class="boxname s-name">ছনধরা বাজার</text></g>`;
const far = '<path class="s-far" d="M0 104q22-22 46-13q16-19 42-7q22-16 44-1q24-14 46 3q22-13 44 1q24-19 50-3q26-15 52 2q22-16 48-2q26-12 48 6v60H0z"/>';
const homes = `${palm(26, 126, .85)}${house(48, 126, .95)}${palm(122, 126, .7)}${house(136, 124, .7)}${palm(208, 126, 1)}`;
const field = '<path class="s-field" d="M0 122q100-8 210 0t210 2v30H0z"/>';
const road = '<path class="s-road" d="M0 131h420v19H0z"/><path class="s-line" d="M6 141h22M50 141h22M94 141h22M138 141h22M182 141h22M226 141h22M270 141h22M314 141h22M358 141h22M402 141h18"/>';
// বড় স্ক্রিনে বাঁ দিকে আরেক টুকরা গ্রাম, আয়নার মতো উল্টো করে জোড়া
export const scene = (wide = innerWidth >= 720) => parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${wide ? '-420 0 840 150' : '0 0 420 150'}" preserveAspectRatio="xMaxYMax slice" class="scene" aria-hidden="true">
<circle class="s-sun" cx="246" cy="42" r="19"/><path class="s-moon" d="M250 16a19 19 0 1 0 17 27a16 16 0 0 1-17-27z"/>
<g class="s-stars"><circle cx="40" cy="20" r="1.500"/><circle cx="96" cy="40" r="1.200"/><circle cx="150" cy="14" r="1.600"/><circle cx="204" cy="30" r="1.200"/><circle cx="286" cy="16" r="1.400"/><circle cx="384" cy="24" r="1.500"/></g>
${wide ? `<g transform="translate(1 0) scale(-1 1)">${far}${homes}${palm(300, 124, .75)}${house(330, 125, .85)}${field}${road}</g>` : ''}
${far}${homes}${palm(412, 128, .8)}${field}${stall}${road}</svg>`);
