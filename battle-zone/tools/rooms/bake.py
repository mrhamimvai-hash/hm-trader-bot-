"""Makes light copies of the furniture for phones: public/models/rooms.bin, rooms.webp (colour) and rooms_n.webp (relief).
usage: python bake.py <folder with one glTF folder (m.gltf) for each Poly Haven model> <public/models>     (python with the bpy module, numpy, pillow)
The file: length of a JSON header (uint32), the header, then for each thing int16 positions (/32767 * scale), int8 normals, uint16 picture places (from the top), uint16 indices.
In the game a thing stands on y = 0, its back towards -z; the fan hangs from y = 0, clocks have their middle there."""
import bpy, sys, json, struct, os
import numpy as np
from PIL import Image
from mathutils import Matrix
src, out = sys.argv[1:3]; W, H = 2048, 2560
# name: model, triangles, scale, cell (column, row, size)
K = dict(bed=('vintage_day_bed', 1700, 1, (0, 0, 512)), dining=('dining_table', 1000, .8, (1, 0, 512)), desk=('metal_office_desk', 1500, .8, (2, 0, 512)), chair=('plastic_monobloc_chair_01', 1300, 1, (3, 0, 512)),
    wchair=('painted_wooden_chair_02', 900, .8, (0, 1, 512)), cabinet=('painted_wooden_cabinet', 1300, 1, (1, 1, 512)), drawers=('WoodenTable_03', 1100, 1, (2, 1, 512)), shelf=('steel_frame_shelves_01', 1100, .1, (3, 1, 512)),
    book=('wooden_bookshelf_worn', 1300, 1, (0, 2, 512)), sofa=('sofa_02', 1500, 1, (1, 2, 512)), stool=('WoodenTable_02', 700, 1, (2, 2, 512)), bench=('WoodenTable_01', 700, .85, (3, 2, 512)),
    fan=('ceiling_fan', 1300, .85, (0, 3, 512)), tv=('Television_01', 900, 1, (1, 3, 512)), clock=('wall_clock', 600, 1, (4, 6, 256)), pot=('brass_pot_01', 700, 1, (5, 6, 256)), jug=('metal_jug', 700, 1, (4, 7, 256)),
    books=('book_encyclopedia_set_01', 700, 1, (5, 7, 256)), carton=('cardboard_box_01', 300, .8, (6, 6, 256)), gallon=('plastic_jerrycan', 500, .85, (7, 6, 256)), food=('long_life_food', 700, 1, (6, 7, 256)), sack=('cement_bag', 300, 1, (7, 7, 256)),
    press=('old_military_compressor', 3200, 1.3, (0, 4, 512)), cart=('tool_cart', 1800, 1, (1, 4, 512)), generator=('portable_generator', 1500, 1.35, (2, 4, 512)), drill=('drill_press_01', 1800, 1.2, (3, 4, 512)))
colour, relief = Image.new('RGB', (W, H), (90, 80, 70)), Image.new('RGB', (W, H), (128, 128, 255)); head, blob = {}, b''; pad = lambda b: b + b'\0' * (-len(b) % 4)
for name, (model, tris, scale, (cx, cy, size)) in K.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/{model}/m.gltf'); ms = [o for o in bpy.data.objects if o.type == 'MESH']
    if name == 'clock':  # the glass would hide the hands
        for o in ms:
            o.data = o.data.copy(); g = [i for i, m in enumerate(o.data.materials) if 'glass' in m.name.lower()]
            if g:
                import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index in g], context='FACES'); b.to_mesh(o.data); b.free()
    for o in ms: o.data = o.data.copy(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.parent = None
    for o in bpy.data.objects: o.select_set(o in ms)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; n = sum(len(p.vertices) - 2 for p in o.data.polygons); o.data.transform(Matrix.Scale(scale, 4))
    m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; uv = me.uv_layers.active.data; seen, V, I = {}, [], []
    for p in me.polygons:
        for l in p.loop_indices:
            v = me.loops[l]; q = me.vertices[v.vertex_index].co; nn = me.corner_normals[l].vector; u = uv[l].uv; k = (v.vertex_index, round(u.x, 4), round(u.y, 4), round(nn.x, 1), round(nn.y, 1), round(nn.z, 1))
            if k not in seen: seen[k] = len(V); V.append((q.x, q.z, -q.y, nn.x, nn.z, -nn.y, u.x, 1 - u.y))
            I.append(seen[k])
    V = np.array(V, np.float32); uvs = V[:, 6:8]; print(name, n, '->', len(I) // 3, 'verts', len(V), 'uv', uvs.min(0).round(2), uvs.max(0).round(2), flush=True); uvs = uvs - np.floor(uvs.min(0) + 1e-3) if uvs.max() > 1.01 and (uvs.max(0) - uvs.min(0)).max() <= 1.01 else uvs % 1.00001
    lo, hi = V[:, :3].min(0), V[:, :3].max(0); mid = (lo + hi) / 2; mid[1] = {'fan': hi[1], 'clock': mid[1]}.get(name, lo[1]); 
    if name == 'clock': mid[2] = lo[2]
    P = V[:, :3] - mid; s = float(np.abs(P).max()); cell = (np.array([cx, cy]) * size + 3 + uvs * (size - 6)) / np.array([W, H])
    tex = f'{src}/{model}/textures'; f = lambda *k: next((f'{tex}/{x}' for x in sorted(os.listdir(tex)) if any(q in x.lower() for q in k) and 'glass' not in x.lower()), None)
    d = Image.open(f('diff', 'col')).convert('RGB').resize((size, size), Image.LANCZOS); a = f('_arm', '_ao'); 
    if a: ao = np.asarray(Image.open(a).convert('RGB').resize((size, size), Image.LANCZOS), np.float32)[..., :1] / 255; d = Image.fromarray((np.asarray(d, np.float32) * (.35 + .65 * ao)).clip(0, 255).astype(np.uint8))
    colour.paste(d, (cx * size, cy * size)); b = f('nor_gl', 'nor')
    if b: relief.paste(Image.open(b).convert('RGB').resize((size, size), Image.LANCZOS), (cx * size, cy * size))
    head[name] = dict(at=len(blob), n=len(V), i=len(I), scale=s, size=[round(float(x), 3) for x in hi - lo])
    blob += pad((P / s * 32767).round().astype('<i2').tobytes()) + pad((V[:, 3:6] * 127).round().astype('i1').tobytes()) + pad((cell * 65535).round().clip(0, 65535).astype('<u2').tobytes()) + pad(np.array(I, '<u2').tobytes())
h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 4); open(f'{out}/rooms.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); colour.save(f'{out}/rooms.webp', quality=80, method=6); relief.resize((W // 2, H // 2), Image.LANCZOS).save(f'{out}/rooms_n.webp', quality=72, method=6)
print({k: v['size'] for k, v in head.items()})
