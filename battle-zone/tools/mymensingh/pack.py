"""The whole district of Mymensingh, 1 : 1, as one file for the game. Data: Overture Maps (OpenStreetMap, ODbL; Google Open Buildings and Microsoft, ODbL).
python fetch.py THEME TYPE NAME W S E N   gets the parts;   python pack.py FOLDER NAMES OUT   writes OUT.bin and OUT.json
FOLDER: bld, seg, water, land_use, cover, place, names, div .parquet;  NAMES: the folder of the npm package bangladesh-geojson (borders of the upazilas, bazars; ODbL)
How many floors a house has is not in the data: it is guessed from its size, its street and how close the houses stand."""
import sys, math, json, re, collections, zlib, os, time, numpy as np, pyarrow.parquet as pq, shapely
from multiprocessing import Pool
from shapely import wkb, STRtree
from shapely.geometry import Polygon, LineString, Point, shape, box as rect
from shapely.ops import substring, split, unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); LON, LAT = 90.405, 24.755; KX, KZ = math.cos(math.radians(LAT)) * 111319.5, 110750; CHUNK, CELL = 128, 1024
T0 = time.time(); say = lambda *a: print(round(time.time() - T0), 's', *a, flush=True)
flat = lambda g: shapely.transform(g, lambda c: np.column_stack(((c[:, 0] - LON) * KX, -(c[:, 1] - LAT) * KZ))); geoms = lambda g: list(getattr(g, 'geoms', [g])); name = lambda d: (d.get('names') or {}).get('primary'); bangla = lambda d: dict((d.get('names') or {}).get('common') or []).get('bn')
STATION = (560, 165)   # the junction itself has no name in the data
WIDTH = dict(trunk=11, primary=9.5, secondary=8, tertiary=6.5, unclassified=4.6, residential=3.8, living_street=3, service=3, track=2.6, pedestrian=3, footway=1.6, path=1.4, steps=1.6); ORDER = [*WIDTH, 'rail']

def turned(p):
    m = shapely.oriented_envelope(p)
    if m.geom_type != 'Polygon': return None
    c = list(m.exterior.coords); a = (c[1][0] - c[0][0], c[1][1] - c[0][1]); b = (c[2][0] - c[1][0], c[2][1] - c[1][1]); return m.centroid.x, m.centroid.y, math.hypot(*a), math.hypot(*b), math.atan2(-a[1], a[0])   # rot as in the game: turned about y
def pieces(p, depth=0):
    """houses of other shapes are cut into rectangles where their corners lie"""
    t = turned(p)
    if not t or t[2] * t[3] < 5: return []
    if depth > 3 or p.area / (t[2] * t[3]) > .86: return [t]
    c = list(p.exterior.coords)[:-1]; best = None
    for i in range(len(c)):
        a, b, d = c[i - 1], c[i], c[(i + 1) % len(c)]; q = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])
        if q > 0 if p.exterior.is_ccw else q < 0: continue
        for g in (t[4], t[4] + math.pi / 2):
            v = (math.cos(g) * 600, -math.sin(g) * 600)
            try: S = [x for x in geoms(split(p, LineString([(b[0] - v[0], b[1] - v[1]), (b[0] + v[0], b[1] + v[1])]))) if x.area > 3]
            except Exception: continue
            if len(S) < 2: continue
            f = sum(u[2] * u[3] for u in map(turned, S) if u)
            if best is None or f < best[0]: best = (f, S)
    return [t] if not best else [r for x in best[1] for r in pieces(x, depth + 1)]
def cut(job):
    out = []
    for i, w in job:
        p = shapely.from_wkb(w); p = p if p.is_valid else p.buffer(0); p = max(geoms(p), key=lambda q: q.area)
        if p.is_empty: continue
        t = turned(p)
        if p.area > 9000 and t and max(t[2], t[3]) / min(t[2], t[3]) < 1.35 and p.area / (t[2] * t[3]) < .86 and len(p.exterior.coords) > 12:   # a stadium: stands in a ring around the field
            c0, n, e = p.centroid, 28, p.exterior; out.append((i, 'field', shapely.to_wkb(p.buffer(-24))))
            for k in range(n):
                q, q2 = e.interpolate(k / n, normalized=True), e.interpolate((k + 1) / n, normalized=True); mx, mz = (q.x + q2.x) / 2, (q.y + q2.y) / 2; L = math.hypot(q2.x - q.x, q2.y - q.y); f = 1 - 9 / math.hypot(mx - c0.x, mz - c0.y); out.append((i, 'stand', (c0.x + (mx - c0.x) * f, c0.y + (mz - c0.y) * f, L * .97, 13, math.atan2(-(q2.y - q.y), q2.x - q.x), L * 13)))
        else: out += [(i, 'part', (*t, p.area)) for t in pieces(p)]
    return out

def main(IN, NAMES, OUT):
    load = lambda n: pq.read_table(f'{IN}/{n}.parquet').to_pylist()
    D = flat(next(wkb.loads(d['geometry']) for d in load('div') if name(d) == 'ময়মনসিংহ জেলা')).buffer(0); AREA = D.buffer(500).simplify(40); shapely.prepare(AREA); shapely.prepare(D)
    b = AREA.bounds; X0, Z0 = (math.floor(v / CELL) * CELL for v in b[:2]); X1, Z1 = (math.ceil(v / CELL) * CELL for v in b[2:]); cols, rows = (X1 - X0) // CHUNK, (Z1 - Z0) // CHUNK; say('box', X0, Z0, X1, Z1, 'squares', cols, rows)
    # ---- roads and rails; only the piece on a bridge is lifted
    lines = []
    for d in load('seg'):
        kind = 'rail' if d['subtype'] == 'rail' else d['class']
        if kind not in ORDER: continue
        whole = flat(wkb.loads(d['geometry']))
        if not AREA.intersects(whole): continue
        high = [(r['between'] or [0, 1]) for r in d['level_rules'] or [] if (r['value'] or 0) > 0]; cuts = sorted({0., 1., *(v for h in high for v in h)})
        for u, v in zip(cuts, cuts[1:]):
            if v - u < 1e-6: continue
            for q in geoms(substring(whole, u, v, normalized=True).intersection(AREA)):
                if q.geom_type == 'LineString' and q.length > 1: lines.append(dict(k=kind, w=1.7 if kind == 'rail' else WIDTH[kind], n=name(d), up=any(h[0] <= u + 1e-6 and v <= h[1] + 1e-6 for h in high), g=q.simplify(.3)))
    roads = [l for l in lines if l['k'] != 'rail']; LR, WR = np.array([l['g'] for l in roads], dtype=object), np.array([l['w'] for l in roads]); busy = np.array([l['g'] for l in roads if l['k'] in ('trunk', 'primary', 'secondary', 'tertiary')], dtype=object); say('streets', len(lines), 'km', round(sum(l['g'].length for l in roads) / 1000))
    # ---- houses as turned rectangles
    t = pq.read_table(f'{IN}/bld.parquet', columns=['geometry', 'num_floors', 'names']); G = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); G = flat(G); keep = shapely.contains(AREA, shapely.centroid(G)) & (shapely.area(G) >= 5); G = G[keep]; FL = np.nan_to_num(t['num_floors'].to_numpy(zero_copy_only=False).astype(float))[keep].astype(int); inside = int(shapely.contains(D, shapely.centroid(G)).sum()); say('houses', len(G), 'in the district', inside)
    called = [(n['primary'], i) for i, n in enumerate(x for x, k in zip(t['names'].to_pylist(), keep) if k) if n and n['primary']]; del t
    E = shapely.oriented_envelope(G); ok = shapely.get_type_id(E) == 3; AR = shapely.area(G); good = np.zeros(len(G), bool); good[ok] = AR[ok] / shapely.area(E[ok]) > .86; plain = np.flatnonzero(good); C = shapely.get_coordinates(E[plain]).reshape(-1, 5, 2); a, c = C[:, 1] - C[:, 0], C[:, 2] - C[:, 1]; mid = C[:, :4].mean(1)
    R = np.column_stack((mid, np.hypot(*a.T), np.hypot(*c.T), np.arctan2(-a[:, 1], a[:, 0]), AR[plain])); src = plain; odd = np.flatnonzero(~good); W = shapely.to_wkb(G[odd]); jobs = [list(zip(odd[k:k + 400].tolist(), W[k:k + 400])) for k in range(0, len(odd), 400)]; stand = np.zeros(len(R), bool); fields = []
    with Pool(4) as pool: got = [r for o in pool.imap_unordered(cut, jobs) for r in o]
    fields = [flatw for _, k, flatw in got if k == 'field']; got = [r for r in got if r[1] != 'field']; R = np.vstack((R, np.array([r[2] for r in got]))); src = np.concatenate((src, [r[0] for r in got])).astype(int); stand = np.concatenate((stand, [r[1] == 'stand' for r in got])).astype(bool); say('boxes', len(R)); del E
    long = np.maximum(R[:, 2], R[:, 3]) > 100   # one byte holds a half length of up to 55 m
    if long.any():
        more = []
        for i in np.flatnonzero(long):
            x, z, p, q, r, ar = R[i]; n = math.ceil(p / 100); m = math.ceil(q / 100)
            for u in range(n):
                for v in range(m): lx, lz = (u + .5) / n * p - p / 2, (v + .5) / m * q - q / 2; more.append((x + lx * math.cos(r) + lz * math.sin(r), z - lx * math.sin(r) + lz * math.cos(r), p / n, q / m, r, ar, src[i], stand[i]))
        M = np.array(more); R = np.vstack((R[~long], M[:, :6])); src = np.concatenate((src[~long], M[:, 6])).astype(int); stand = np.concatenate((stand[~long], M[:, 7])).astype(bool)
    x, z, A, B, rot, area = R.T.copy(); P = shapely.points(x, z); i, dr = STRtree(LR).query_nearest(P, return_distance=True, all_matches=False); road = np.zeros(len(P), int); dist = np.zeros(len(P)); road[i[0]] = i[1]; dist[i[0]] = dr; i, d2 = STRtree(busy).query_nearest(P, return_distance=True, all_matches=False); db = np.zeros(len(P)); db[i[0]] = d2; w = WR[road]
    foot = shapely.get_coordinates(shapely.line_interpolate_point(LR[road], shapely.line_locate_point(LR[road], P)))
    # the front looks to the street, and nobody lives on the street
    front = np.arctan2(foot[:, 0] - x, foot[:, 1] - z); k = np.round((front - rot) / (math.pi / 2)).astype(int); sw = k % 2 == 1; A[sw], B[sw] = B[sw], A[sw].copy(); rot = (rot + k * math.pi / 2) % (2 * math.pi)
    nx, nz = (x - foot[:, 0]) / np.maximum(dist, .01), (z - foot[:, 1]) / np.maximum(dist, .01); reach = np.abs(nx * np.cos(rot) - nz * np.sin(rot)) * A / 2 + np.abs(nx * np.sin(rot) + nz * np.cos(rot)) * B / 2; over = w / 2 + .5 - (dist - reach); hit = (over > 0) & (w > 2.5) & ~stand; gone = hit & ((over > 5) | (dist < .5)); mv = hit & ~gone; x[mv] += nx[mv] * over[mv]; z[mv] += nz[mv] * over[mv]; dist[mv] += over[mv]; say('moved off the street', int(mv.sum()), 'left out', int(gone.sum()))
    # what was pushed off one street may now stand on another: that goes
    c, s = np.cos(rot), np.sin(rot); q = np.stack([np.column_stack((x + a * A / 2 * c + b * B / 2 * s, z - a * A / 2 * s + b * B / 2 * c)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1); body = shapely.polygons(q); wide = WR > 2.5; i, j = STRtree(body).query(shapely.buffer(LR[wide], np.maximum(.4, WR[wide] / 2 - .9), quad_segs=2, cap_style='flat'), predicate='intersects'); inroad = np.zeros(len(x), bool); inroad[j] = True; inroad &= ~stand; gone |= inroad; say('still on a street', int(inroad.sum()))
    H = collections.Counter(zip((x // 100).astype(int).tolist(), (z // 100).astype(int).tolist())); near = {}
    def crowd(p):
        if p not in near: near[p] = sum(H.get((p[0] + u, p[1] + v), 0) for u in (-1, 0, 1) for v in (-1, 0, 1)) / 9
        return near[p]
    dens = np.array([crowd(p) for p in zip((x // 100).astype(int).tolist(), (z // 100).astype(int).tolist())]); rnd = np.array([zlib.crc32(b'%d %d' % p) for p in zip(np.round(x * 4).astype(int).tolist(), np.round(z * 4).astype(int).tolist())]) / 2 ** 32
    core = np.minimum(1, dens / 40); gap = dist - w / 2 - B / 2; small = np.minimum(A, B); shop = (gap < 7) & (db < 26 + 20 * (dens > 25)) & (small > 2.6) & ((dens > 14) | (rnd < .3)); fl = FL[src]
    tin = ((area < 30 + 60 * (1 - core) ** 2) & (rnd < .95 - .58 * core) & ~shop) | (area < 14); lim = 1 + np.minimum(5, area / 45) * (.35 + .65 * core) * np.where(db < 40, 1.35, 1); f = np.clip(np.round(lim * (.45 + .75 * rnd) + 2 * ((area > 260) & (rnd > .55) & (core > .3))), 1, 9); f = np.where(area > 700, np.minimum(f, 4), f); f = np.where(small < 4.2, 1, f); f = np.where(small < 5.5, np.minimum(f, 2), f); f = np.where(tin, 1, f); f = np.where(fl > 0, np.minimum(15, fl), f).astype(int); kind = np.where(tin & (fl == 0), 2, np.where(shop, 1, np.where((area > 700) & (dens < 14), 3, 0)))
    f[stand] = 2; kind[stand] = 3
    # ---- schools, mosques, hospitals … : the big house at the place gets that use, and a board with its real name
    USE = [(4, r'school|college|universit|madra|madra?sh?a|biddal|biddya|academy|institute|বিদ্যালয়|বিদ্যালয়|স্কুল|কলেজ|মাদ্রাসা|মাদরাসা|একাডেমি|বিশ্ববিদ্যালয়|সঃপ্রাঃ|বিদ্যা নিকেতন|বিদ্যানিকেতন|নিকেতন|ইনস্টিটিউট'), (5, r'mosque|masjid|mosjid|মসজিদ'), (6, r'hospital|health complex|clinic|হাসপাতাল|স্বাস্থ্য|ক্লিনিক'), (7, r'railway station|rail station|রেলস্টেশন|রেলওয়ে স্টেশন|railway junction$'), (8, r'temple|mandir|মন্দির')]
    NO = r'debat|batch|class ?es|league|student|শিক্ষার্থী|ছাত্র|club|alumni|ব্যাচ|page|online|অনলাইন|store|shop|library|fc\b|association|পরিবার|coaching|কোচিং|quarter|road$|রোড$|plant|express|এক্সপ্রেস|office|pharma|computer|training|driving|former|সাবেক|bus stop|^car|কার ক্লিনিক|dental|physio|vet|^mosque$|^school$|mor$|more$'
    def use(n): return 0 if re.search(NO, n, re.I) else next((k for k, r in USE if re.search(r, n, re.I)), 0)
    def one(n):   # names written in both scripts: the Bangla one is kept
        if re.search('[A-Za-z]{3}', n) and re.search('[\u0980-\u09ff]{3}', n): b = re.sub(r'\s+', ' ', re.sub(r"[A-Za-z.()&_'/|-]+", ' ', n)).strip(' ,'); return b if use(b) else re.sub(r'[^\x00-\x7f]+', ' ', n)
        return n
    clean = lambda n: tidy(one(n))
    tidy = lambda n: re.sub(r'[\s,._।-]*(মুক্তাগাছা|ফুলপুর|হালুয়াঘাট|ভালুকা)?[\s,._।-]*(,? ?mymen?si?n?g?h?|ময়মনসিংহ)[\s,.।]*$', '', re.sub(r'\s+', ' ', n)).strip(' ,.।-_') or n
    want = []
    for d in load('place'):
        n = name(d)
        if n and (d['confidence'] or 0) > .55 and use(n) and all(ord(ch) < 0x3000 for ch in n) and len(n) < 64: p = flat(wkb.loads(d['geometry'])); want.append((d['confidence'], clean(n), use(n), p.x, p.y))
    for n, i in called:
        if use(n) and len(n) < 64: p = shapely.centroid(G[i]); want.append((2, clean(n), use(n), p.x, p.y))
    want.append((3, 'ময়মনসিংহ জংশন', 7, *STATION))
    want.sort(key=lambda q: -q[0]); order = np.lexsort(((x - X0) // CHUNK, (z - Z0) // CHUNK)); order = order[~gone[order]]; back = np.full(len(x), -1); back[order] = np.arange(len(order)); tree = STRtree(shapely.points(x, z)); marks, taken, seen = [], set(), []
    for conf, n, k, px, pz in want:
        if not D.contains(Point(px, pz)): continue
        key = re.sub(r'\W|high|school|জামে', '', n.lower()); c = [i for i in tree.query(Point(px, pz).buffer(8 if conf == 2 else 70)) if back[i] >= 0 and i not in taken and not stand[i]]
        if not c or any(key == s[0] and math.hypot(s[1] - px, s[2] - pz) < 900 for s in seen): continue
        i = max(c, key=lambda i: min(area[i], 900 if k != 5 else 260) / (30 + math.hypot(x[i] - px, z[i] - pz)))
        if A[i] * B[i] < 38 or math.hypot(x[i] - px, z[i] - pz) > 75: continue
        if A[i] < B[i] and k != 5: rot[i] = (rot[i] + math.pi / 2) % (2 * math.pi); A[i], B[i] = B[i], A[i]
        taken.add(i); seen.append((key, px, pz)); kind[i] = k; f[i] = 1 if k in (5, 7, 8) else max(1, min(4, f[i] if f[i] > 1 else 1 + (area[i] > 160) + (area[i] > 420))); marks.append([n, k, i])
    marks = [[n, k, int(back[i])] for n, k, i in marks]; say('named', collections.Counter(m[1] for m in marks))
    # ---- the file: how many houses stand in every square of 128 m, then where they stand in it
    x, z, A, B, rot, f, kind = (v[order] for v in (x, z, A, B, rot, f, kind)); ci, cj = ((x - X0) // CHUNK).astype(int), ((z - Z0) // CHUNK).astype(int); cnt = np.bincount(cj * cols + ci, minlength=cols * rows).astype('<u2'); half = lambda v: np.where(v / 2 <= 8, np.maximum(8, np.round(v / 2 * 20)), np.minimum(255, np.round(160 + (v / 2 - 8) * 2))).astype('u1')
    open(OUT + '.bin', 'wb').write(b''.join(v.tobytes() for v in (cnt, np.minimum(639, np.round((x - X0 - ci * CHUNK) * 5)).astype('<u2'), np.minimum(639, np.round((z - Z0 - cj * CHUNK) * 5)).astype('<u2'), half(A), half(B), (np.round(rot / (2 * math.pi) * 256).astype(int) % 256).astype('u1'), (f + (kind << 4)).astype('u1'))))
    # ---- water, parks, fields, woods; numbers in half metres, each point counted from the last
    def path(c):
        q = np.round(np.asarray(c)[:, :2] * 2).astype(int); return np.vstack((q[:1], np.diff(q, axis=0))).ravel().tolist()
    ring = lambda p, s: path(p.simplify(s).exterior.coords[:-1])
    def areas(rows, keep, s, least=60):
        o = []
        for d in rows:
            k = keep(d)
            if not k: continue
            for g in geoms(flat(wkb.loads(d['geometry']))):
                if g.geom_type != 'Polygon' or not AREA.intersects(g): continue
                for q in geoms(g.buffer(0).intersection(AREA)):
                    if q.geom_type == 'Polygon' and q.area > least and len(q.simplify(s).exterior.coords) > 3: o.append([k, ring(q, s), [ring(Polygon(r), s) for r in q.interiors if Polygon(r).area > 400]])
        return o
    WA = load('water'); water = areas(WA, lambda d: 1 if d['class'] in ('river', 'oxbow') or d['subtype'] == 'river' else 0 if d['class'] in ('swimming_pool', 'wastewater') else 2, .8); canals = []
    for d in WA:
        if d['class'] in ('canal', 'stream', 'drain', 'ditch', 'river'):
            for g in geoms(flat(wkb.loads(d['geometry']))):
                if g.geom_type == 'LineString':
                    for q in geoms(g.intersection(AREA)):
                        if q.geom_type == 'LineString' and q.length > 5: canals.append(path(q.simplify(.8).coords))
    KIND = dict(park=1, recreation_ground=1, pitch=3, playground=1, cemetery=1, grave_yard=1, grass=1, school=2, college=2, university=2, hospital=2, stadium=3, garden=1); land = areas(load('land_use'), lambda d: KIND.get(d['class']), .8); land += [[3, ring(shapely.from_wkb(g), .7), []] for g in fields]; land += areas(load('cover'), lambda d: 4 if d['subtype'] == 'forest' else 0, 12, 4000)
    # ---- names: towns, bazars, unions, villages
    UP = json.load(open(f'{NAMES}/src/data/bangladesh.geojson'))['features']; towns = []; FIX = {'Dhobaura': 'ধোবাউড়া', 'Fulbaria': 'ফুলবাড়ীয়া', 'Gauripur': 'গৌরীপুর', 'Mymensingh Sadar': 'ময়মনসিংহ সদর', 'Nandail': 'নান্দাইল'}; upa = []
    for u in UP:
        if u['properties']['district_name'] == 'Mymensingh': n = u['properties']['name']; g = flat(shape(u['geometry'])); upa.append((FIX.get(n, u['properties']['bn_name']), n, g))
    named = []
    for d in load('names'):
        p = flat(wkb.loads(d['geometry']))
        if d['subtype'] in ('locality', 'neighborhood') and D.contains(p): named.append((name(d), bangla(d), 0 if d['class'] in ('town', 'city') else 2, p.x, p.y))
    for u in json.load(open(f'{NAMES}/src/data/bd-bazars.geojson'))['features']:
        p = flat(shape(u['geometry']).centroid); n = u['properties']['name']; bn = re.sub(r'[A-Za-z(),]+', ' ', n).strip()
        if D.contains(p) and n and not re.search(r'enterprise|store|ষ্টোর|এন্টারপ্রাইজ|complex', n, re.I): named.append((re.sub(r'\s*[^\x00-\x7f].*$', '', n).strip() or bn, re.sub(r'\s+', ' ', bn) or None, 1, p.x, p.y))
    names = []
    for n, bn, k, px, pz in sorted(named, key=lambda q: (q[2], q[0])):
        if not any(math.hypot(px - o[3], pz - o[4]) < (700 if o[2] == k else 250) and (o[0].lower()[:5] == n.lower()[:5] or math.hypot(px - o[3], pz - o[4]) < 120) for o in names): names.append([n, bn, k, round(px), round(pz)])
    from bangla import villages, latin; here = os.path.dirname(os.path.abspath(__file__)); BN = json.load(open(here + '/names_bn.json')); names = [[n, bn if bn and not bn.isascii() else BN.get(n, bn), k, x, z] for n, bn, k, x, z in names]; names = [[latin(n) if not n.isascii() else n, bn or n, k, x, z] for n, bn, k, x, z in names]
    for n, bn, lon, lat in json.load(open(here + '/unions.json')): names.append([n, bn, 2, round((lon - LON) * KX), round(-(lat - LAT) * KZ)])
    names = villages(names, [[n, *q] for n, *q in json.load(open(here + '/villages_bn.json')) + json.load(open(here + '/villages.json'))], lambda lon, lat: ((lon - LON) * KX, -(lat - LAT) * KZ))
    pts = lambda g, s: [[round(v) for c in q.simplify(s).exterior.coords[:-1] for v in c] for q in geoms(g)]
    road_names = sorted({l['n'] for l in lines if l['n']}); ix = {n: i for i, n in enumerate(road_names)}
    js = dict(box=[X0, Z0, X1, Z1], count=len(x), houses=inside, names=road_names, kinds=ORDER, lines=[[ORDER.index(l['k']), ix.get(l['n'], -1), int(l['up']), path(np.asarray(l['g'].coords) * 2.5)] for l in lines], water=water, canals=canals, land=land, marks=marks, places=names, upazilas=[[bn, en, pts(g, 60)[0]] for bn, en, g in upa], border=pts(D, 25)[0])
    json.dump(js, open(OUT + '.json', 'w'), ensure_ascii=False, separators=(',', ':')); say('water', len(water), len(canals), 'land', len(land), 'names', len(names), collections.Counter(n[2] for n in names)); print({k: len(json.dumps(v, ensure_ascii=False)) for k, v in js.items()}); print(*[(e, os.path.getsize(OUT + e), len(zlib.compress(open(OUT + e, 'rb').read(), 9))) for e in ('.bin', '.json')])
if __name__ == '__main__': main(*sys.argv[1:4])
