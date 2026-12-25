# The insides of the shops (sample)

Not part of the game yet: shown first, built in after approval. The sample page `../street/town.html` already shows them in the real streets; the game itself shows only the new pictures on the walls until `setShops` is called.

- `src/view/shops.js`: which shop stands in which bay of a house, the eight kinds of rooms (two arrangements each) and `Shops`, which draws the rooms round the camera; further away the wall shows a picture of the same room.
- `tools/shops/atlas.py` cuts the goods out of seven sheets of pictures (made with an AI image tool, not kept here) into `public/town/shops.webp` and `shops.json`.
- `index.html`, `S.front(k)` and `tools/shops/fronts.py` make the pictures for the walls from the rooms.
