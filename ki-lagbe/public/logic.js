// দাম ও সময়ের হিসাব। সার্ভার আর ব্রাউজার দুই জায়গাতেই এই একই ফাইল চলে।
export const DAY = 86400000;
const DHAKA = 6 * 3600000;

export const toEnDigits = s => String(s ?? '').replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));

export function normPhone(s) {
  const d = toEnDigits(s).replace(/[^\d]/g, '').replace(/^(00)?880?(?=1)/, '0');
  return /^01[3-9]\d{8}$/.test(d) ? d : null;
}
export function normAnyPhone(s) {
  const d = toEnDigits(s).replace(/[^\d+]/g, '');
  return /^\+?\d{7,15}$/.test(d) ? d : null;
}

export const validQty = (q, step) =>
  typeof q === 'number' && Number.isFinite(q) && q > 0 && q <= 200 &&
  Math.abs(q / step - Math.round(q / step)) < 1e-6;

export const lineTotal = (price, qty) => Math.round(price * qty);

// lines: [{price, qty, weight}]; price null মানে দাম এখনো বসেনি
// gift = কয়েকটা ডেলিভারির পর পাওয়া উপহার। এমনিতেই ফ্রি বা জরুরি হলে উপহার খরচ হয় না
export function quote(lines, zone, urgent, rules, gift = false) {
  let subtotal = 0, weight = 0, unpriced = 0;
  for (const l of lines) {
    if (l.price == null) { unpriced++; continue; }
    subtotal += lineTotal(l.price, l.qty);
    weight += (l.weight || 0) * l.qty;
  }
  weight = Math.round(weight * 100) / 100;
  const free = !urgent && rules.freeOver > 0 && subtotal >= rules.freeOver;
  const gifted = !!gift && !urgent && !free;
  const delivery = urgent ? zone.urgent : free || gifted ? 0 : zone.charge;
  const heavy = weight > rules.heavyKg ? rules.heavyFee : 0;
  return {
    subtotal, weight, delivery, heavy, free, gifted, unpriced,
    total: subtotal + delivery + heavy,
    belowMin: unpriced === 0 && subtotal < rules.minOrder,
  };
}

export const dhakaDate = ms => new Date(ms + DHAKA).toISOString().slice(0, 10);
const dhakaTime = ms => new Date(ms + DHAKA).toISOString().slice(11, 16);

// এখন যেসব ডেলিভারি রাউন্ড বাছা যায়
export function openSlots(now, rules) {
  const out = [], time = dhakaTime(now);
  if (rules.urgentOn && time >= rules.urgentFrom && time < rules.urgentTo)
    out.push({ id: `${dhakaDate(now)}_urgent`, date: dhakaDate(now), slot: 'urgent', day: 0 });
  for (const day of [0, 1])
    for (const slot of ['am', 'pm'])
      if (day > 0 || time < rules[slot + 'Cutoff'])
        out.push({ id: `${dhakaDate(now + day * DAY)}_${slot}`, date: dhakaDate(now + day * DAY), slot, day, time: rules[slot + 'Time'] });
  return out;
}
