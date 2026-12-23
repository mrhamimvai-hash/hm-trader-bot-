# DEAT-WISH: Battle Zone

ব্রাউজারে চলা 3D ব্যাটল রয়্যাল (ধাপ ১: একা বনাম ৯ বট)।

- `npm install`, তারপর `npm run dev` : চালানো
- `npm test` : খেলার নিয়মের টেস্ট
- `npm run build && npm run smoke -- laptop` (বা `phone`) : আসল ব্রাউজারে পুরো খেলা টেস্ট (Playwright লাগে)

`src/sim` খেলার নিয়ম (গ্রাফিক্স ছাড়া), `src/view` 3D, `src/ui` স্ক্রিন, কন্ট্রোল ও সাউন্ড, `tools/textures.py` টেক্সচার বানায়।

## Credits
- Characters: Quaternius (https://quaternius.com), CC0 1.0
- Normal maps (`public/tex/n_*`): @pmndrs/assets, CC0 1.0
- Font: Anek Bangla, SIL Open Font License
- Everything else (map, textures, guns, sounds, code) was made for this game.
