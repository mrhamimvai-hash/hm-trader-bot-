// বিদেশ থেকে দেওয়া অর্ডারে বাড়ির লোকের কাছে লোকেশন চাওয়ার মেসেজ। phone বাংলাদেশের ০১... নম্বর
export function askHome(by, link, phone) {
  const text = encodeURIComponent(`আসসালামু আলাইকুম। ${by} আপনাদের বাড়ির জন্য "কি লাগবে" থেকে বাজার পাঠাচ্ছেন। বাড়ি চিনতে লোকেশন লাগবে। বাড়িতে বসে এই লিংকে ঢুকে "বাড়ির লাইভ লোকেশন দিন" চাপুন: ${link}`);
  return { wa: `https://wa.me/88${phone}?text=${text}`, sms: `sms:+88${phone}?body=${text}` };
}
