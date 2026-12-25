# How Shuvro and Neel were made

Real-looking people from pictures, all on a normal computer without a graphics card.

1. `pictures/`: front, back and side of each man, cut out. They were generated for this game (vidIQ image tool); neither is a real person.
2. `run.py` + `field.py`: the shape from the front picture with TripoSG (code and weights MIT). `tidy.py` (Neel's fringe) and `leg.py` (Shuvro's right leg) repair it.
3. `photoman.py <name>`: size, bones from `rudra.bin`, skin weights, three levels of detail, colours from the three pictures, normal map. `coat0.py` and `coat.py` make the long coat move, `fix_<name>.py` clean the colours. Result: `public/humans/<name>.bin/.webp/_n.webp`.

The scripts look for `concept/<name>-<view>-cut.png` (the pictures as PNG) and `tsg/<name>.ply` beside them.
4. `card.py <name> <dir> public/humans/<name>_front.webp`: the front photograph cut out with soft hair, for the lobby (`src/view/stage.js`, sizes in `FRONT`).
5. `legs.py <name> <in.bin> <out.bin> [<in_front.webp> <out_front.webp>]`: fills the legs so that they fit the body; the lobby photograph gets the same width. Run it once on the result of step 3 (for Neel after `waist.py`), not twice.
6. `soles.py`: black soles for Neel, on the model and the photograph. Last step.
7. The lobby's turning views: an eight-second turntable clip from the front photograph (vidIQ, MiniMax H3, finished in 1080p), its frames in `f/<name>/`, person masks from `rembg` (birefnet-general-lite) in `seg/<name>/`, then `turncut.py <name>` and `turnpack.py <name> <dir> public/humans/<name>_turn.bin`.
8. The head in the match: `headpack.py <name> <dir> public/humans` lays the 72 photographed heads onto the head of the 3D person (`public/humans/<name>_head.webp`, numbers for `src/view/heads.js`).
9. `cloth.py shuvro <dir> <bin> <in.webp> <out.webp>`: the white cloth painted from the turning photographs. Run it on the sheet of step 5, not twice.
10. `hands.py <name> <old rudra.bin> <ara3d-data/assets> <in> <out>`: cuts the fused hands of the solid off below the wristband or the cuff and puts on hands with separate fingers (MakeHuman, CC0) in all three levels, painted on a strip added below the sheet (2048 x 2560); also lightens the hand's shadow on the white coat. `rudra.bin` is the figure of `tools/humans.py`. For Shuvro the glove has a cuff of its own with a rolled hem inside a narrower sleeve, and creases over the joints and the wrist, in the colour and in the normal map. Last of all, not twice.
