"""Lets the clothes of one person fall into real folds. Runs inside Blender's Python (module bpy); humans.py calls it.

    python cloth.py <in.npz> <out.npz>     in: v, f (quads, -1 = triangle), uv, fu, bv, bf, pin, grow   out: v, n (normal picture), ao
"""
import sys, bpy, numpy as np
a = np.load(sys.argv[1]); N = int(a['size']); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection
def mesh(name, v, f, uv=None, fu=None):
    m = bpy.data.meshes.new(name); m.from_pydata((v / 10).tolist(), [], [[i for i in q if i >= 0] for q in f.tolist()]); m.validate(); m.shade_smooth()
    if uv is not None:
        l = m.uv_layers.new(name='u'); k = 0
        for q in fu.tolist():
            for i in q:
                if i >= 0: l.data[k].uv = uv[i]; k += 1
    o = bpy.data.objects.new(name, m); col.objects.link(o); return o
body = mesh('body', a['bv'], a['bf']); c = body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .004; body.collision.cloth_friction = 25
low = mesh('low', a['v'], a['f'], a['uv'], a['fu']); high = low.copy(); high.data = low.data.copy(); col.objects.link(high); g = high.vertex_groups.new(name='pin')
for i, w in enumerate(a['pin'].tolist()):
    if w > 0: g.add([i], w, 'REPLACE')
s = high.modifiers.new('s', 'SUBSURF'); s.levels = int(a['sub']); s.subdivision_type = 'SIMPLE'; bpy.context.view_layer.objects.active = high; bpy.ops.object.modifier_apply(modifier='s')
k = high.modifiers.new('k', 'CLOTH'); t = k.settings; t.quality = 6; t.mass = .25; t.tension_stiffness = t.compression_stiffness = 25; t.shear_stiffness = 8; t.bending_stiffness = float(a['bend']); t.air_damping = 2; t.vertex_group_mass = 'pin'; t.pin_stiffness = 1; t.shrink_min = -float(a['grow']); k.collision_settings.distance_min = .003; k.collision_settings.use_self_collision = False; k.collision_settings.collision_quality = 3
T = int(a['frames']); k.point_cache.frame_end = T; sc.frame_end = T
for f in range(1, T + 1): sc.frame_set(f)
d = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(high.evaluated_get(d)); out = bpy.data.objects.new('out', m); col.objects.link(out); m.shade_smooth()
sm = out.modifiers.new('m', 'SMOOTH'); sm.factor = .5; sm.iterations = 2; ss = out.modifiers.new('s', 'SUBSURF'); ss.levels = 1; ss.render_levels = 1
n = len(a['v']); P = np.zeros(len(m.vertices) * 3); m.vertices.foreach_get('co', P); P = P.reshape(-1, 3)[:n]; V = low.data.vertices; V.foreach_set('co', P.ravel()); low.data.update()
high.hide_render = True; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; mat = bpy.data.materials.new('m'); mat.use_nodes = True; low.data.materials.append(mat); im = bpy.data.images.new('i', N, N, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; x = mat.node_tree.nodes.new('ShaderNodeTexImage'); x.image = im; mat.node_tree.nodes.active = x
for o in bpy.data.objects: o.select_set(False)
out.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low; res = {}
def grab(): p = np.zeros(N * N * 4, np.float32); im.pixels.foreach_get(p); return p.reshape(N, N, 4)[::-1, :, :3].copy()
sc.cycles.samples = 4; bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.08, margin=8, normal_space='TANGENT'); res['n'] = grab()
low.hide_render = False; body.hide_render = True; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .12; sc.cycles.samples = 24; bpy.ops.object.bake(type='AO', use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.08, margin=8); res['ao'] = grab()[..., 0]
np.savez(sys.argv[2], v=P * 10, **res); print('cloth', n, 'points, moved', np.abs(P * 10 - a['v']).max().round(2), 'dm at most')
