# Final Rush

3D ব্যাটল রয়্যাল, ব্রাউজার আর Android এ চলে (একা, বট স্কোয়াড নিয়ে, বা অনলাইনে বন্ধুদের সাথে)।

- `npm install`, তারপর `npm run dev` : চালানো
- `npm test` : খেলার নিয়ম, চরিত্র, ভাষা ও স্ক্রিন সাজানোর টেস্ট
- `npm run build && npm run smoke -- laptop` (বা `phone`) : আসল ব্রাউজারে পুরো খেলা টেস্ট (Playwright লাগে)
- `npm run onefile` : এক ফাইলের অফলাইন গেম, `dist/Final-Rush.html`
- `KEY_PASS=... npm run apk` : Android অ্যাপ, `dist/Final-Rush.apk` (কী লাগবে দেখো `tools/android/build.sh` এ)

## অনলাইন
- `server/` : একাউন্ট, বন্ধু আর রুমের সার্ভার (Vercel Functions + Neon Postgres, লগইন Clerk দিয়ে)। Vercel প্রজেক্টের নাম `final-rush-game`; root directory `battle-zone/server`। ঠিকানাটা `package.json` এর `server` এ
- এখন ডাটাবেসসহ পুরো সার্ভার একটা Vercel Sandbox এ চলে (`server/box/main.mjs`), নাম `final-rush-server`। প্রথম খেলোয়াড় এলে জাগে, কেউ না থাকলে ঘুমায়; `server/lib/gate.js` সব কল সেখানে পাঠায়। সব একাউন্ট ওখানেই থাকে, তাই ওটা মুছবে না। `lib` বা `box` এর কোড বদলালে `server/lib/box.js` এর `V` এক বাড়াও
- নিজের Postgres দিলে (`DATABASE_URL`) Sandbox লাগে না। Gmail/Facebook লগইনের জন্য Clerk লাগবে
- সব environment variable: `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (Neon দেয়), `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` (Clerk দেয়)
- নিজের কম্পিউটারে: `PG=postgres://... node server/dev.mjs 5600`, তারপর `FR_SERVER=http://127.0.0.1:5600 npm run dev`। এখানে লগইনের পাতাটা শুধু পরীক্ষার
- টেস্ট: `cd server && PGTEST=postgres://... npm test`; দুই ব্রাউজারে পুরো খেলা: `test/online.mjs`
- ম্যাচ চলে হোস্টের ফোনে (`src/net/host.js`), বাকিরা দেখে আর নিজের চলাফেরা পাঠায় (`src/net/guest.js`); হোস্ট চলে গেলে আরেকজন হোস্ট হয়

`src/sim` খেলার নিয়ম (গ্রাফিক্স ছাড়া), `src/view` 3D, `src/ui` স্ক্রিন, কন্ট্রোল, ভাষা ও সাউন্ড। `tools/textures.py` টেক্সচার আর `tools/humans.py` চরিত্র বানায়।
নতুন লেখা যোগ করলে কোডে বাংলায় লেখো, ইংরেজিটা `src/ui/lang.js` এ দাও (টেস্ট বাদ পড়া লেখা ধরে)।

## Credits
- Shuvro and Neel: made for this game from generated pictures, shaped with TripoSG (MIT), see `tools/people/README.md`
- People (bodies, skin, clothes, hair): MakeHuman community, CC0 1.0, from the npm package `ara3d-data`; vests, packs, helmets and pads were made for this game
- Walking, running and jumping: recordings of real people from the CMU Graphics Lab Motion Capture Database (http://mocap.cs.cmu.edu, created with funding from NSF EIA-0196217), BVH conversion by Bruce Hahne; retargeted with `tools/moves.mjs`
- Punch, hit and fall clips (`tools/src/adventurer.glb`): Quaternius (https://quaternius.com), CC0 1.0
- Ground, walls, brick, wood, tin, bark, rock and leaves (`public/tex`): photographs from Poly Haven (https://polyhaven.com), CC0 1.0, prepared with `tools/surfaces.py` and `tools/leaves.py`; `n_rough`, `n_cloth`: @pmndrs/assets, CC0 1.0
- Font: Anek Bangla, SIL Open Font License
- Bird song (`public/audio/birds.mp3`): real recordings from freesound.org, all CC0; the list is in `samples/birdsong/README.md`
- Sports car: "Car Concept" by Eric Chadwick, CC BY 4.0, changed; the other four vehicles were made for this game, see `tools/cars/README.md`
- Gunshots and reloading (`public/audio/g_*.mp3`): recordings from freesound.org, all CC0, mixed with `tools/sounds/guns.py` (the list is in that file)
- Engine sounds (`public/audio/engine_*.mp3`): real recordings from freesound.org, all CC0
- Furniture, goods and machines in the houses (`public/models/rooms*`): models from Poly Haven (https://polyhaven.com), CC0 1.0: vintage_day_bed, dining_table, metal_office_desk, plastic_monobloc_chair_01, painted_wooden_chair_02, painted_wooden_cabinet, WoodenTable_01/02/03, steel_frame_shelves_01, wooden_bookshelf_worn, sofa_02, ceiling_fan, Television_01, wall_clock, brass_pot_01, metal_jug, book_encyclopedia_set_01, cardboard_box_01, plastic_jerrycan, long_life_food, cement_bag, old_military_compressor, tool_cart, portable_generator, drill_press_01; made light with `tools/rooms/bake.py`
- Cover and lobby pictures (`public/ui/cover.webp`, `stage.webp`): rendered for this game from its own people and vehicles and the Mymensingh sample town, with CC0 surfaces and sky from Poly Haven
- Guns (`public/models/gun_*`): seven from pictures made for this game with an AI image tool, four drawn with own code; all shaped with `tools/guns`
- The real district of Mymensingh (`public/town/town.*`): © OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings, Microsoft ML Buildings, bangladesh-geojson (borders of the upazilas, bazars); Open Database License (ODbL). Names of the villages: GeoNames (CC BY 4.0), put into Bangla letters by `tools/mymensingh/bangla.py`. Made with `tools/mymensingh/`. Floors, colours and shop names are invented.
- Rickshaws, autos and the people of the streets (`public/street`): made for this game, see `samples/street/README.md`; the people are invented, from pictures made with an AI image tool
- Leaves, bark, lawn, asphalt and sky of the district (`public/tex/{rain,mango,fronds,plants,bark,lawn,asphalt,sky}.webp`), the goods of the shops (`public/town/shops.webp`) and the fronts of the old buildings: from pictures made for this game with an AI image tool, prepared with `tools/nature` and `tools/shops`
- Everything else (map, other textures, guns, other sounds, code) was made for this game.
- Maps: Mymensingh City (`src/sim/city.js`, drawn by `src/view/cityview.js`) and the village (`src/sim/world.js`). Shop names are made up.
