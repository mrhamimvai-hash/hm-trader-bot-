# Rickshaws, autos and people for the streets of the roaming mode 

Shown first, then approved and built in with 0.10.0. The models are in `public/street`; who goes where is worked out by `src/sim/traffic.js` and `src/sim/folk.js`, drawn by `src/view/streetlife.js`.

| what | how it is made |
| --- | --- |
| rickshaw, auto (battery easy bike) | built part by part in Blender (`rickshaw.py`, `auto.py`), painted, worn and lit by `skin.py` with `skin_*.py`; two levels of detail, about 1 MB each |
| Rahim, Tanvir, Salma, Hashem | invented people: pictures from the front, back and side were generated, a solid was worked out of the front picture (TripoSG), then `people/person.py` lays the pictures on it, gives it the bones of the game's people and writes three levels of detail; about 2 MB each |
| walking, standing, sitting, pedalling, steering | `src/view/walker.js` and `src/view/street.js` |

- `studio.html` one thing at a time, `town.html` in the real streets (dev server: `npx vite`).
- `people/hem.py` closes holes the solid has in a long thin shirt; `people/fix_*.py` is what only one person needs.
- The pictures of the people and the solids are not kept here (large, only needed for a rebuild).
