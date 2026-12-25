# The real Mymensingh, 1 : 1 (a sample, not yet in the game)

A map for roaming without fights: 12.8 x 10.8 km of the town with every street, house, pond and the river where they really are.

- `index.html`: the town in 3D (`T.shot`, `T.traffic`, `T.film` in the console), `map.html`: the same data as a flat map. Both need the dev server.
- Data and licence: see the credits in the README of the game. `tools/mymensingh/` makes the files again.
- Code meant for the game: `src/sim/town.js` (houses, streets, heights, walls) and `src/view/townview.js` (drawing in squares of 128 m around the camera).
