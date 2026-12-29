# কি লাগবে

ছনধরা ও আশেপাশের গ্রামে বাজার পৌঁছে দেওয়ার ওয়েবসাইট।

- `/` কাস্টমার
- `/admin` অ্যাডমিন (পাসওয়ার্ড লাগে)
- `/rider` ডেলিভারির লোক (অ্যাডমিন থেকে পাওয়া কোড লাগে)

## চালু করা (ফোন থেকেই হয়)

1. https://dash.cloudflare.com এ ফ্রি অ্যাকাউন্ট খুলুন।
2. নিচের বোতাম চাপুন, GitHub যুক্ত করুন।
3. `ADMIN_PASSWORD` ঘরে কমপক্ষে ১০ অক্ষরের কঠিন পাসওয়ার্ড দিন। এটা কাউকে দেবেন না, GitHub-এও লিখবেন না।
4. Deploy চাপুন। শেষে `ki-lagbe.....workers.dev` লিংক পাবেন।

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/mrhamimvai-hash/hm-trader-bot-/tree/claude/gifted-carson-jn4irr/ki-lagbe)

## চালুর পর

1. `/admin` এ ঢুকে **পণ্য** থেকে আসল দাম বসান। শুরুর সব দাম নমুনা।
2. **ডেলিভারির লোক** এ নাম, ছবি দিন, লগইন কোড নিন।
3. **সেটিংস** এ bKash/Nagad নম্বর ও Telegram দিন (না দিলেও চলে)।
4. **দোকান খোলা** টিক দিয়ে সেভ করুন।

## প্রতিদিন

অর্ডার এলে ফোন করে **নিশ্চিত করুন**, লিখে দেওয়া জিনিসের দাম বসান, **আজকের বাজার** দেখে কিনুন, লোক বাছুন। সে রওনা দেবে আর কাস্টমারের ৪ সংখ্যার কোড দিয়ে শেষ করবে।

## ডেভেলপারের জন্য

`npm install`, `.dev.vars` এ `ADMIN_PASSWORD=...`, তারপর `npm run dev`। পরীক্ষা: `npm test`।
Cloudflare Workers + D1। টেবিল আর নমুনা পণ্য প্রথমবার চালু হলে নিজে তৈরি হয় (`src/db.js`)। দামের নিয়ম `public/logic.js`।
