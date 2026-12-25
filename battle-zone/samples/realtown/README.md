# The real Mymensingh, 1 : 1 (the sample that became the roaming mode)

A map for roaming without fights. The game now holds the whole district (mode `roam`: `src/sim/roam.js`, `src/view/roamview.js`, `src/ui/townmap.js`).

- `index.html`: the town in 3D (`T.shot`, `T.traffic`, `T.film` in the console). Needs the dev server. The flat map is in the game itself: tap the small map.
- Data and licence: see the credits in the README of the game. `tools/mymensingh/` makes the files again.
- Code meant for the game: `src/sim/town.js` (houses, streets, heights, walls) and `src/view/townview.js` (drawing in squares of 128 m around the camera).
