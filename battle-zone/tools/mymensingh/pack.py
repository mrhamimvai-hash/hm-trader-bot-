"""The real town of Mymensingh, 1 : 1, as one small file for the game. Data: Overture Maps (OpenStreetMap, ODbL; Google Open Buildings and Microsoft, ODbL).
python fetch.py THEME TYPE NAME W S E N   gets the parts;   python pack.py FOLDER OUT   writes OUT.bin and OUT.json
How many floors a house has is not in the data: it is guessed from its size, its street and how close the houses stand."""
import sys, math, json, struct, zlib, collections, numpy as np, pyarrow.parquet as pq
from shapely import wkb, STRtree, points
from shapely.geometry import Polygon, LineString, Point, box as rect
IN, OUT = sys.argv[1:3]; LON, LAT = 90.405, 24.755; KX, KZ = math.cos(math.radians(LAT)) * 111319.5, 110750; X0, Z0, X1, Z1 = -6400, -4900, 6400, 5900
pt = lambda c: ((c[0] - LON) * KX, -(c[1] - LAT) * KZ); load = lambda n, **k: pq.read_table(f'{IN}/{n}.parquet', **k).to_pylist(); name = lambda d: (d.get('names') or {}).get('primary'); geoms = lambda g: list(getattr(g, 'geoms', [g]))
clip = rect(X0, Z0, X1, Z1)
# ---- roads and rails
WIDTH = dict(trunk=11, primary=9.5, secondary=8, tertiary=6.5, unclassified=4.6, residential=3.8, living_street=3, service=3, track=2.6, pedestrian=3, footway=1.6, path=1.4, steps=1.6); ORDER = list(WIDTH); lines = []
from shapely.ops import substring
for d in load('seg'):
    whole = LineString([pt(c) for c in wkb.loads(d['geometry']).coords]); kind = 'rail' if d['subtype'] == 'rail' else d['class']
    if kind != 'rail' and kind not in WIDTH: continue
    high = [(r['between'] or [0, 1]) for r in d['level_rules'] or [] if (r['value'] or 0) > 0]; cuts = sorted({0., 1., *(v for h in high for v in h)})   # only the piece on the bridge is lifted
    for u, v in zip(cuts, cuts[1:]):
        if v - u < 1e-6: continue
        for q in geoms(substring(whole, u, v, normalized=True).intersection(clip)):
            if q.geom_type == 'LineString' and q.length > 1: lines.append(dict(k=kind, w=1.7 if kind == 'rail' else WIDTH[kind], n=name(d), up=any(h[0] <= u + 1e-6 and v <= h[1] + 1e-6 for h in high), g=q.simplify(0.25)))
roads = [l for l in lines if l['k'] != 'rail']; tree = STRtree([l['g'] for l in roads]); busy = [l for l in roads if l['k'] in ('trunk', 'primary', 'secondary', 'tertiary')]; tbusy = STRtree([l['g'] for l in busy])
# ---- houses: turned rectangles; houses of other shapes are cut into rectangles where their corners lie
fields = []; T = pq.read_table(f'{IN}/bld.parquet', columns=['geometry', 'num_floors', 'class', 'names']).to_pylist(); H = []
def turned(p):
    m = p.minimum_rotated_rectangle
    if m.geom_type != 'Polygon': return None
    c = list(m.exterior.coords); a = (c[1][0] - c[0][0], c[1][1] - c[0][1]); b = (c[2][0] - c[1][0], c[2][1] - c[1][1]); return m.centroid.x, m.centroid.y, math.hypot(*a), math.hypot(*b), math.atan2(-a[1], a[0])   # rot as in the game: turned about y
def pieces(p, depth=0):
    t = turned(p)
    if not t or t[2] * t[3] < 5: return []
    if depth > 3 or p.area / (t[2] * t[3]) > .86: return [t]
    c = list(p.exterior.coords)[:-1]; best = None; from shapely.ops import split
    ang = [t[4], t[4] + math.pi / 2]
    for i in range(len(c)):
        a, b, d = c[i - 1], c[i], c[(i + 1) % len(c)]
        if (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]) > 0 if p.exterior.is_ccw else (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]) < 0: continue
        for q in ang:
            v = (math.cos(q) * 400, -math.sin(q) * 400)
            try: S = [x for x in geoms(split(p, LineString([(b[0] - v[0], b[1] - v[1]), (b[0] + v[0], b[1] + v[1])]))) if x.area > 3]
            except Exception: continue
            if len(S) < 2: continue
            f = sum(turned(x)[2] * turned(x)[3] if turned(x) else 0 for x in S)
            if best is None or f < best[0]: best = (f, S)
    return [t] if not best else [r for x in best[1] for r in pieces(x, depth + 1)]
for i, d in enumerate(T):
    for g in geoms(wkb.loads(d['geometry'])):
        p = Polygon([pt(c) for c in g.exterior.coords])
        if not p.is_valid: p = p.buffer(0)
        if p.is_empty or p.geom_type != 'Polygon' or p.area < 5 or not clip.contains(p.centroid): continue
        t = turned(p)
        if p.area > 9000 and t and max(t[2], t[3]) / min(t[2], t[3]) < 1.35 and p.area / (t[2] * t[3]) < .86:   # the stadium: stands in a ring around the field
            fields.append(p.buffer(-24)); c0, n = p.centroid, 28; e = p.exterior
            for k in range(n):
                q, q2 = e.interpolate(k / n, normalized=True), e.interpolate((k + 1) / n, normalized=True); mx, mz = (q.x + q2.x) / 2, (q.y + q2.y) / 2; L = math.hypot(q2.x - q.x, q2.y - q.y); f = 1 - 9 / math.hypot(mx - c0.x, mz - c0.y)
                H.append((c0.x + (mx - c0.x) * f, c0.y + (mz - c0.y) * f, L * .97, 13, math.atan2(-(q2.y - q.y), q2.x - q.x), L * 13, 2, 'stadium', i))
            continue
        for t in pieces(p): H.append((*t, p.area, d['num_floors'] or 0, d['class'] or '', i))
A = np.array([h[:6] for h in H]); print('houses', len({h[8] for h in H}), 'boxes', len(H)); C = points(A[:, :2]); near = STRtree(C)
i1, dist = tree.query_nearest(C, return_distance=True, all_matches=False); near_road = dict(zip(i1[0], zip(i1[1], dist))); i2, d2 = tbusy.query_nearest(C, return_distance=True, all_matches=False); big = dict(zip(i2[0], d2))
cell = collections.Counter((int(x // 100), int(z // 100)) for x, z in A[:, :2])
rows = []; sizes = collections.Counter()
for i, h in enumerate(H):
    x, z, a, b, rot, area, fl, cls, src = h; j, dr = near_road[i]; r = roads[j]; db = big[i]; q = r['g'].interpolate(r['g'].project(Point(x, z))); dens = np.mean([cell[(int(x // 100) + u, int(z // 100) + v)] for u in (-1, 0, 1) for v in (-1, 0, 1)])
    rnd = zlib.crc32(b'%d %d' % (round(x * 4), round(z * 4))) / 2 ** 32
    # the front looks to the street
    front = math.atan2(q.x - x, q.y - z); k = round((front - rot) / (math.pi / 2)); 
    if k % 2: a, b = b, a
    rot = (rot + k * math.pi / 2) % (2 * math.pi); gap = dr - r['w'] / 2 - b / 2; shop = gap < 7 and db < 26 + 20 * (dens > 25) and min(a, b) > 2.6; core = min(1, dens / 40)
    tin = area < 30 + 30 * (1 - core) and rnd < .92 - .55 * core and not shop or area < 14
    if fl: f = fl
    elif tin: f = 1
    else: lim = 1 + min(5, area / 45) * (.35 + .65 * core) * (1.35 if db < 40 else 1); f = max(1, min(9, round(lim * (.45 + .75 * rnd) + (2 if area > 260 and rnd > .55 and core > .3 else 0))))
    if area > 700 and not fl: f = min(f, 4)
    if min(a, b) < 4: f = min(f, 3)
    kind = 2 if tin else 1 if shop else 3 if area > 700 and dens < 14 else 0; sizes[(kind, f)] += 1
    rows.append((x, z, a / 2, b / 2, rot, f, kind))
print(sorted(sizes.items()))
rows.sort(key=lambda r: (int((r[1] - Z0) // 128), int((r[0] - X0) // 128)))
O = np.zeros(len(rows), dtype=[('x', '<u2'), ('z', '<u2'), ('hx', '<u2'), ('hz', '<u2'), ('rot', 'u1'), ('f', 'u1')]); R = np.array(rows)
O['x'] = np.round((R[:, 0] - X0) * 5); O['z'] = np.round((R[:, 1] - Z0) * 5); O['hx'] = np.clip(np.round(R[:, 2] * 20), 1, 65535); O['hz'] = np.clip(np.round(R[:, 3] * 20), 1, 65535); O['rot'] = np.round(R[:, 4] / (2 * math.pi) * 256).astype(int) % 256; O['f'] = np.minimum(15, R[:, 5].astype(int)) + (R[:, 6].astype(int) << 4)
open(OUT + '.bin', 'wb').write(b''.join(O[k].tobytes() for k in ('x', 'z', 'hx', 'hz', 'rot', 'f')))
# ---- water, parks and fields, names of places everybody knows
ring = lambda p, s: [round(v * 2) / 2 for c in p.simplify(s).exterior.coords[:-1] for v in c]
def areas(rows, keep, s):
    o = []
    for d in rows:
        k = keep(d)
        if not k: continue
        for g in geoms(wkb.loads(d['geometry'])):
            if g.geom_type != 'Polygon': continue
            p = Polygon([pt(c) for c in g.exterior.coords], [[pt(c) for c in r.coords] for r in g.interiors]).buffer(0).intersection(clip)
            for q in geoms(p):
                if q.geom_type == 'Polygon' and q.area > 60: o.append(dict(k=k, n=name(d), p=ring(q, s), h=[ring(Polygon(r), s) for r in q.interiors if Polygon(r).area > 400]))
    return o
W = load('water'); water = areas(W, lambda d: 'river' if d['class'] == 'river' else 'pond', .7); canals = []
for d in W:
    for g in geoms(wkb.loads(d['geometry'])):
        if g.geom_type == 'LineString' and d['class'] in ('canal', 'stream', 'drain', 'ditch'):
            for q in geoms(LineString([pt(c) for c in g.coords]).intersection(clip)):
                if q.geom_type == 'LineString' and q.length > 5: canals.append([round(v * 2) / 2 for c in q.simplify(.7).coords for v in c])
G = dict(park='green', recreation_ground='green', pitch='pitch', playground='green', cemetery='green', grass='green', school='yard', college='yard', university='yard', hospital='yard', stadium='pitch', garden='green'); land = areas(load('land_use'), lambda d: G.get(d['class']), .7)
land += [dict(k='pitch', n=None, p=ring(f, .7), h=[]) for f in fields]
PUBLIC = {'college_university', 'high_school', 'hospital', 'park', 'train_station', 'museum', 'muslim_place_of_worship', 'hindu_place_of_worship', 'government_office', 'historic_site'}; places = []
for d in load('place'):
    g = wkb.loads(d['geometry']); x, z = pt((g.x, g.y))
    if d['basic_category'] in PUBLIC and (d['confidence'] or 0) > .55 and clip.contains(Point(x, z)): places.append([name(d), d['basic_category'], round(x), round(z), round(d['confidence'], 2)])
places.sort(key=lambda p: -p[4]); names = sorted({l['n'] for l in lines if l['n']}); ix = {n: i for i, n in enumerate(names)}
js = dict(box=[X0, Z0, X1, Z1], count=len(rows), names=names, kinds=[*ORDER, 'rail'], lines=[[[*ORDER, 'rail'].index(l['k']), ix.get(l['n'], -1), int(l['up']), [round(v * 5) for c in l['g'].coords for v in c]] for l in lines], water=water, canals=canals, land=land, places=places)
json.dump(js, open(OUT + '.json', 'w'), ensure_ascii=False, separators=(',', ':')); import os
print('lines', len(lines), 'km', round(sum(l['g'].length for l in roads) / 1000), 'water', len(water), 'land', len(land), 'places', len(places)); print(*[(e, os.path.getsize(OUT + e), len(zlib.compress(open(OUT + e, 'rb').read(), 9))) for e in ('.bin', '.json')])
