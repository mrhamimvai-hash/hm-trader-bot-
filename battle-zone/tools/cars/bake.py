"""Makes light copies of the five vehicles for phones and packs them into public/models/cars.bin.
usage: python bake.py <folder with jeep/pickup/bike/amphi.glb> <CarConcept.gltf> <work folder> <kind>     (python with the bpy module; once for each kind)
       python bake.py join <work folder> <public/models>
Every vehicle also gets one picture, car_<kind>.webp: what the detailed model had and the light one lost. Red and green are the direction of the
surface (bolts, gaps, treads), blue is how much daylight gets there (dark in corners, under the car, behind the wheels).
The file: length of a JSON header (uint32), the header, then for each part int16 positions, int8 normals, uint16 picture places, uint8 colours, uint16 indices."""
import sys, json, struct, math, os, pickle
PAD = lambda b: b + b'\0' * (-len(b) % 4)
if sys.argv[1] == 'join':
    import numpy as np
    from PIL import Image
    def clear(a): a[(a == (128, 128, 0)).all(2)] = (128, 128, 215); return a  # places without any surface: no dark edges when the picture gets small
    head, blob = {}, b''
    for kind in [k for k in ('jeep', 'pickup', 'bike', 'amphi', 'super') if os.path.exists(f'{sys.argv[2]}/{k}.pkl')]:
        h, b = pickle.load(open(f'{sys.argv[2]}/{kind}.pkl', 'rb')); head[kind] = h
        for p in h['parts'].values(): p['at'] += len(blob)
        blob += b; Image.fromarray(clear(np.load(f'{sys.argv[2]}/{kind}.npy'))).save(f'{sys.argv[3]}/car_{kind}.webp', quality=82, method=6)
    h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 4); open(f'{sys.argv[3]}/cars.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print('bytes', 4 + len(h) + len(blob)); sys.exit()
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
src, sup, out, only = sys.argv[1:5]
W, SHEET = 2048, []                                                          # the picture: the body on top, wheels and the rest in squares below
PAINT, BIT, SHINY, GLASS, LAMP, TAIL = range(6)
C = dict(paint=(PAINT, 0xffffff), paint2=(PAINT, 0xffffff), trim=(BIT, 0x17181a), dark=(BIT, 0x0d0d0e), rubber=(BIT, 0x101010), tyre=(BIT, 0x1a1816), chrome=(SHINY, 0xd8dadb), metal=(SHINY, 0x8b8d8f), rim=(SHINY, 0xa9acae), disc=(SHINY, 0x8d8f90), seat=(BIT, 0x3a2c22), glass=(GLASS, 0x2a3838), mirror=(SHINY, 0xc8d2d6), lamp=(LAMP, 0xffffff), tail=(TAIL, 0xffffff), amber=(BIT, 0xc45a08), lining=(BIT, 0x3a3833), canvas=(BIT, 0x5d5a40), orange=(BIT, 0xc4491a), plate=(BIT, 0xf1efe6), platew=(BIT, 0xf1efe6), engine=(SHINY, 0x55575a))
S = {'Paint 1 Carmine': (PAINT, 0xffffff), 'Paint 2 Carmine': (BIT, 0x0c0c0e), 'Mechanical': (BIT, 0x1a1b1c), 'Material_2': (BIT, 0x141416), 'Mirror': (SHINY, 0xc8d2d6), 'Glass': (GLASS, 0x182022), 'Headlight': (LAMP, 0xffffff), 'Brakelight': (TAIL, 0xffffff), 'Signallight': (BIT, 0xc45a08), 'Interior 1': (BIT, 0x1b1b1d), 'Interior 3 Carmine': (BIT, 0x7a4a10), 'Hardware': (SHINY, 0x9a9c9e), 'Floormat': (BIT, 0x141414), 'Panel Sides': (BIT, 0x18181a), 'Interior 2': (BIT, 0x2a2a2c), 'Dashboard': (BIT, 0x101012), 'License': (BIT, 0xf1efe6), 'Tireside': (BIT, 0x181716), 'Tiretread': (BIT, 0x151413), 'Disc': (SHINY, 0x8d8f90), 'Brake': (BIT, 0xa02010), 'Rim2': (SHINY, 0x2a2b2d), 'Rim1': (SHINY, 0x8f9294)}
four = lambda f, b, x, r: [[x, r, -f, 1], [-x, r, -f, 1], [x, r, -b, 0], [-x, r, -b, 0]]
KINDS = dict(
    jeep=dict(tris=15000, wheel=2300, paint=0x3c4a2c, wheels=four(1.42, -1.28, .74, .39), steer=[-.4, 1.15, -.38, -1.15], rim=0xb9b4a4),
    pickup=dict(tris=15000, wheel=2300, paint=0x7d1410, wheels=four(1.62, -1.6, .77, .385), steer=[-.4, 1.15, -.5, -1.15]),
    bike=dict(tris=13000, wheel=3000, paint=0x0c2f8a, wheels=[[0, .3, -.68, 1, 'wheelf'], [0, .31, .68, 0]], rim=0x141517),
    amphi=dict(tris=15000, wheel=1900, paint=0x4c5638, paint2=0x3a4048, wheels=[[s * 1.02, .52, -y, int(i == 0)] for i, y in enumerate((1.55, 0, -1.45)) for s in (1, -1)], steer=[-.45, 1.62, -.62, -1.1]),
    super=dict(tris=20000, wheel=3000, paint=0xf09a00))

def bake(low, high, size, ground):
    """the detail of `high`, as a picture for `low`"""
    S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 24; S.render.threads_mode = 'FIXED'; S.render.threads = 2
    if not S.world: S.world = bpy.data.worlds.new('w')
    S.world.light_settings.distance = .7; img = bpy.data.images.new('b', size, size, float_buffer=True, is_data=True); mats = []
    for i, m in enumerate(low.data.materials):
        c = bpy.data.materials.new('b' + m.name); c.use_nodes = True; n = c.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; c.node_tree.nodes.active = n; n.select = True; mats.append((m, c)); low.data.materials[i] = c
    for o in bpy.data.objects: o.hide_render = o not in (low, high); o.select_set(o in (low, high))
    floor = None
    if ground: bpy.ops.mesh.primitive_plane_add(size=30); floor = bpy.context.object; floor.select_set(False); low.select_set(True); high.select_set(True)
    bpy.context.view_layer.objects.active = low; res = []
    for kind in ('NORMAL', 'AO'):
        own = kind == 'AO'; high.hide_render = own; high.select_set(not own); low.select_set(True); bpy.context.view_layer.objects.active = low  # the light is measured on the light copy itself: a ray to the detailed one can slip through a door and find the dark inside
        bpy.ops.object.bake(type=kind, use_selected_to_active=not own, cage_extrusion=0 if own else .02, max_ray_distance=0 if own else .045, margin=6, use_clear=True); a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); res.append(a.reshape(size, size, 4).copy())
    if floor: bpy.data.objects.remove(floor)
    for i, (m, c) in enumerate(mats): low.data.materials[i] = m
    n, a = res; bad = n[..., 2] < .72; n[bad] = (.5, .5, 1, 1); return np.dstack([n[..., 0], n[..., 1], np.clip(a[..., 0], 0, 1)])

def pack(obj, target, pal, over={}, size=1024, ground=False, far=0):
    """obj -> arrays; first small stuff goes, then flat areas are joined, then the rest is thinned out"""
    high = obj.copy(); high.data = obj.data.copy(); bpy.context.collection.objects.link(high); bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); bpy.context.view_layer.objects.active = high; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    me = obj.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0006)
    bm.faces.ensure_lookup_table(); seen = set(); drop = []
    for f in bm.faces:
        if f in seen: continue
        isle, todo = [], [f]; seen.add(f)
        while todo:
            q = todo.pop(); isle.append(q)
            for e in q.edges:
                for n in e.link_faces:
                    if n not in seen: seen.add(n); todo.append(n)
        P = [v.co for q in isle for v in q.verts]; d = max(max(p[i] for p in P) - min(p[i] for p in P) for i in range(3))
        if d < .035: drop += isle
    bmesh.ops.delete(bm, geom=drop, context='FACES'); bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(4), verts=bm.verts, edges=bm.edges, delimit={'MATERIAL'}); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); n = len(bm.faces); bm.free()
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
    if n > target: m = obj.modifiers.new('d', 'DECIMATE'); m.ratio = target / n; bpy.ops.object.modifier_apply(modifier='d')
    for a in list(me.attributes):
        if a.name == 'custom_normal': me.attributes.remove(a)
    for u in list(me.uv_layers): me.uv_layers.remove(u)
    me.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0025, area_weight=.2); bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38)); me = obj.data; rows = sum(1 for q in SHEET if q[1] == W // 2)
    x, y = (0, 0) if size == W else (rows % 2 * size, W + rows // 2 * size); SHEET.append((bake(obj, high, size, ground), size, x, y)); bpy.data.objects.remove(high)
    out = [write(obj, pal, over, size, x, y)]
    if n > far:
        bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj; m = obj.modifiers.new('d', 'DECIMATE'); m.ratio = far / len(obj.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50)); out.append(write(obj, pal, over, size, x, y))
    return out

def write(obj, pal, over, size, px, py):
    me = obj.data; me.calc_loop_triangles(); uv = me.uv_layers[0].data
    key, V, tri = {}, [], [[] for _ in range(6)]
    for t in me.loop_triangles:
        name = me.materials[t.material_index].name; cls, col = pal[name]; col = over.get(name, col)
        for l in t.loops[::-1]:                                          # mirrored: the driver sits on the right, as in Bangladesh
            p = me.vertices[me.loops[l].vertex_index].co; q = me.corner_normals[l].vector; t2 = uv[l].uv; at = ((px + t2.x * size), (py + (1 - t2.y) * size)); k = (-round(p.x, 4), round(p.z, 4), -round(p.y, 4), -round(q.x, 1), round(q.z, 1), -round(q.y, 1), col, round(at[0], 1), round(at[1], 1))
            if k not in key: key[k] = len(V); V.append((-p.x, p.z, -p.y, -q.x, q.z, -q.y, col, *at))
            tri[cls].append(key[k])
    A = np.array([v[:6] for v in V]); hi = float(np.abs(A[:, :3]).max()); col = np.array([[v[6] >> 16 & 255, v[6] >> 8 & 255, v[6] & 255, 255] for v in V], np.uint8)
    pos = np.round(A[:, :3] / hi * 32767).astype('<i2'); nor = np.round(A[:, 3:6] * 127).astype('i1'); place = np.array([v[7:9] for v in V]); idx = np.array(sum(tri, []), '<u2'); assert len(V) < 65536
    g, at = [], 0
    for c, t in enumerate(tri):
        if t: g.append([c, at, len(t)]); at += len(t)
    return dict(n=len(V), i=len(idx), scale=hi, groups=g), PAD(pos.tobytes()) + PAD(nor.tobytes()), place, col.tobytes() + PAD(idx.tobytes())

def load(f): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); bpy.context.view_layer.update()
def join(objs, turn=Matrix()):
    objs = [o for o in objs if o.type == 'MESH' and len(o.data.polygons)]; mats = {}
    bm = bmesh.new(); me = bpy.data.meshes.new('j')
    for o in objs:
        t = bmesh.new(); t.from_mesh(o.data); t.transform(turn @ o.matrix_world); tmp = bpy.data.meshes.new('t')
        for f in t.faces:
            m = o.data.materials[f.material_index]; f.material_index = mats.setdefault(m.name, len(mats))
        if (turn @ o.matrix_world).determinant() < 0: bmesh.ops.reverse_faces(t, faces=t.faces)
        t.to_mesh(tmp); t.free(); bm.from_mesh(tmp)
    bm.to_mesh(me); bm.free()
    for n in mats: me.materials.append(bpy.data.materials[n])
    o = bpy.data.objects.new('j', me); bpy.context.collection.objects.link(o); return o
def under(o): return [o] + [q for c in o.children for q in under(c)]
def boxof(o, names):
    P = [o.data.vertices[v].co for p in o.data.polygons if o.data.materials[p.material_index].name in names for v in p.vertices]
    return [[min(p[i] for p in P) for i in range(3)], [max(p[i] for p in P) for i in range(3)]] if P else None

head, blob = {}, b''
PARTS = []
def add(kind, part, res):
    for name, r in zip((part, part + '_far'), res): PARTS.append((name, r)); print(kind, name, r[0]['i'] // 3, 'triangles', r[0]['n'], 'points', flush=True)
def finish(kind):
    global blob; H = max(y + z for _, z, _, y in SHEET); pic = np.zeros((H, W, 3), np.float32); pic[:] = (.5, .5, 1)
    for a, z, x, y in SHEET: pic[y:y + z, x:x + z] = a[::-1]
    np.save(f'{out}/{kind}.npy', (pic * 255 + .5).astype(np.uint8))
    for name, (h, a, place, b) in PARTS: h['at'] = len(blob); blob += a + (np.clip(place / (W, H), 0, 1) * 65535 + .5).astype('<u2').tobytes() + b; head[kind]['parts'][name] = h
    pickle.dump((head[kind], blob), open(f'{out}/{kind}.pkl', 'wb'))
for kind, K in KINDS.items():
    if kind != only: continue
    head[kind] = dict(paint=K['paint'], parts={}); H = head[kind]
    if kind != 'super':
        load(f'{src}/{kind}.glb'); ob = bpy.data.objects; over = {'rim': K['rim']} if 'rim' in K else {}
        pal = dict(C)
        if 'paint2' in K: pal['paint2'] = (BIT, K['paint2'])
        body = join([o for o in ob if o.name.startswith('body')]); b = boxof(body, ('plate', 'platew')); H['box'] = [list(v) for v in body.bound_box][0] + list([list(v) for v in body.bound_box][6])
        mirror = lambda w: [-w[0]] + w[1:]
        H['wheels'] = [mirror(w) for w in K['wheels']]; H['steer'] = mirror(K['steer']) if 'steer' in K else None
        sets = {n: join([o for o in ob if o.type == 'MESH' and o.name.split('_')[0] == n]) for n in {o.name.split('_')[0] for o in ob if o.type == 'MESH' and o.name != 'j'} if n != 'body' and not n.startswith('j')}
        add(kind, 'body', pack(body, K['tris'], pal, over, W, True, 3000))
        for n, o in sorted(sets.items()): add(kind, n, pack(o, 500 if n == 'steer' else K['wheel'], pal, over, W // 2, False, 60 if n == 'steer' else 220))
    else:
        load(sup); ob = bpy.data.objects; turn = Matrix.Rotation(math.pi, 4, 'Z'); H['wheels'] = []; rolls = {}; used = set()
        for n in ('WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'):
            rolls[n] = under(ob[n]); used |= set(rolls[n])
        used |= {o for o in ob if 'Emblem' in o.name or (o.parent and 'Emblem' in o.parent.name)}
        for n in ('WheelFrontL', 'WheelFrontR'): ob[n].rotation_mode = 'QUATERNION'; ob[n].rotation_quaternion = ob[n.replace('Front', 'Rear')].matrix_basis.to_quaternion()
        bpy.context.view_layer.update(); body = join([o for o in ob if o not in used], turn)
        for n in rolls:
            w = join(rolls[n], turn); P = [v.co for v in w.data.vertices]; c = [(min(p[i] for p in P) + max(p[i] for p in P)) / 2 for i in range(3)]; r = (max(p.z for p in P) - min(p.z for p in P)) / 2; H['wheels'].append([-c[0], c[2], -c[1], int('Front' in n), n]); 
            for v in w.data.vertices: v.co -= Vector(c)
            rolls[n] = w; print(n, c, r)
        z = min(v.co.z for v in body.data.vertices); H['box'] = list(body.bound_box[0]) + list(body.bound_box[6]); add(kind, 'body', pack(body, K['tris'], S, {}, W, True, 3600)); H['steer'] = None
        for n, w in rolls.items(): add(kind, n, pack(w, K['wheel'], S, {}, W // 2, False, 260))
finish(only)
