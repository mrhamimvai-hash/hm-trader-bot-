"""Blender helpers for vehicles. x = right, y = forward, z = up, metres, z=0 is the ground."""
import bpy, bmesh, math
from mathutils import Vector, Matrix
C=bpy.context; pi=math.pi
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(n):
    return bpy.data.materials.get(n) or bpy.data.materials.new(n)
def obj(bm,m,grp='body'):
    me=bpy.data.meshes.new(m); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); me.materials.append(mat(m))
    o=bpy.data.objects.new(m,me); C.scene.collection.objects.link(o); o['g']=grp; return o
def bake(o):
    d=C.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(d),preserve_all_data_layers=True,depsgraph=d); o.modifiers.clear(); o.data=me; return o
def mod(o,t,**k):
    m=o.modifiers.new(t,t)
    for a,b in k.items(): setattr(m,a,b)
    return m
def bev(o,w=.01,seg=2,ang=35): mod(o,'BEVEL',width=w,segments=seg,limit_method='ANGLE',angle_limit=math.radians(ang)); return bake(o)
def cut(o,*tools,op='DIFFERENCE',keep=False):
    for t in tools:
        m=mod(o,'BOOLEAN',object=t,operation=op,solver='EXACT'); bake(o)
        if not keep: bpy.data.objects.remove(t)
    first=o.data.materials[0]
    for p in o.data.polygons: p.material_index=0
    o.data.materials.clear(); o.data.materials.append(first)
    return o
def move(o,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=None):
    M=Matrix.Translation((x,y,z))@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(rx,4,'X')@Matrix.Rotation(ry,4,'Y')
    if s: M=M@Matrix.Diagonal((*s,1))
    o.data.transform(M)
    if s and s[0]*s[1]*s[2]<0: o.data.flip_normals()
    return o
def dup(o,grp=None):
    n=bpy.data.objects.new(o.name,o.data.copy()); C.scene.collection.objects.link(n); n['g']=grp or o['g']; return n
def mirror(o): return move(dup(o),s=(-1,1,1))
def pair(o): return [o,mirror(o)]
def box(x,y,z,w,d,h,m,r=.01,seg=2,grp='body',**k):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(w,d,h),verts=bm.verts); o=obj(bm,m,grp)
    if r: bev(o,min(r,.49*min(w,d,h)),seg)
    return move(o,x,y,z,**k)
def cyl(x,y,z,r,l,m,axis='x',r2=None,n=28,b=.004,grp='body',**k):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=l); o=obj(bm,m,grp)
    if b: bev(o,b,2)
    if axis=='x': move(o,ry=pi/2)
    if axis=='y': move(o,rx=-pi/2)
    return move(o,x,y,z,**k)
def poly(pts,a,b,m,plane='yz',r=0,grp='body'):
    """a flat outline made thick. yz: from x=a to b; xy: z from a to b; xz: y from a to b"""
    bm=bmesh.new(); P={'yz':lambda u,v,t:(t,u,v),'xy':lambda u,v,t:(u,v,t),'xz':lambda u,v,t:(u,t,v)}[plane]
    A=[bm.verts.new(P(u,v,a)) for u,v in pts]; B=[bm.verts.new(P(u,v,b)) for u,v in pts]; n=len(pts); bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i],A[(i+1)%n],B[(i+1)%n],B[i]))
    o=obj(bm,m,grp); return bev(o,r,2) if r else o
def rnd(pts,r,n=5):
    """round the corners of an outline"""
    out=[]; N=len(pts)
    for i,p in enumerate(pts):
        rr=r[i] if isinstance(r,(list,tuple)) else r
        p=Vector(p[:2]); a=Vector(pts[i-1][:2])-p; b=Vector(pts[(i+1)%N][:2])-p; ang=a.angle(b); d=min(rr/math.tan(ang/2),a.length*.49,b.length*.49); A=p+a.normalized()*d; B=p+b.normalized()*d
        for k in range(n+1): t=k/n; out.append(tuple(A*(1-t)**2+p*2*t*(1-t)+B*t*t))
    return out
def ribbon(pts,w,a,b,plane='yz',closed=True):
    """thin groove cutter that follows an outline"""
    n=len(pts); V=[Vector(p) for p in pts]; L=[];R=[]
    for i,p in enumerate(V):
        u=(p-V[i-1]) if (i or closed) else (V[1]-p); v=(V[(i+1)%n]-p) if (i<n-1 or closed) else u
        u=u.normalized() if u.length>1e-7 else v.normalized(); v=v.normalized() if v.length>1e-7 else u; t=(u+v); t=t.normalized() if t.length>1e-6 else u; q=Vector((-t.y,t.x))*w/2; L.append(p+q); R.append(p-q)
    bm=bmesh.new(); P={'yz':lambda u,v,t:(t,u,v),'xy':lambda u,v,t:(u,v,t),'xz':lambda u,v,t:(u,t,v)}[plane]
    vv=[[bm.verts.new(P(p.x,p.y,t)) for p in s] for s,t in ((L,a),(R,a),(R,b),(L,b))]
    for i in range(n if closed else n-1):
        j=(i+1)%n
        for k in range(4): bm.faces.new((vv[k][i],vv[k][j],vv[(k+1)%4][j],vv[(k+1)%4][i]))
    if not closed: bm.faces.new([vv[k][0] for k in range(4)]); bm.faces.new([vv[k][-1] for k in range(3,-1,-1)])
    return obj(bm,'cut')
def loft(st,m,sub=2,crease=(),ends=True,grp='body',ecrease=0):
    """st: [(y,[(x,z),...half section from bottom middle to top middle])]; the first and last x must be 0"""
    bm=bmesh.new(); rows=[]
    for y,h in st: full=[(x,z) for x,z in h]+[(-x,z) for x,z in h[-2:0:-1]]; rows.append([bm.verts.new((x,y,z)) for x,z in full])
    n=len(rows[0]); K=bm.edges.layers.float.new('crease_edge'); H=len(st[0][1])
    for a,b in zip(rows,rows[1:]):
        for i in range(n): bm.faces.new((a[i],a[(i+1)%n],b[(i+1)%n],b[i]))
    if ends:
        for r in (rows[0],rows[-1]):
            for i in range(H-1):
                a,b=r[i],r[i+1]; c,d=r[(n-i-1)%n],r[(n-i)%n]; q=[]; [q.append(v) for v in (a,b,c,d) if v not in q]; bm.faces.new(q) if len(q)>2 else None
    for e in bm.edges:
        for idx,val in crease:
            for r0,r1 in zip(rows,rows[1:]):
                if {e.verts[0],e.verts[1]} in ({r0[idx],r1[idx]},{r0[(n-idx)%n],r1[(n-idx)%n]}): e[K]=val
        if ecrease and any(e.verts[0] in r and e.verts[1] in r for r in (rows[0],rows[-1])) and len(e.link_faces)==2: e[K]=max(e[K],ecrease)
    o=obj(bm,m,grp)
    if sub: mod(o,'SUBSURF',levels=sub,render_levels=sub); bake(o)
    return o
def spin(prof,m,n=48,axis='x',grp='body',x=0,y=0,z=0,**k):
    """turn a profile [(radius, along)] round an axis"""
    bm=bmesh.new(); rows=[]
    for i in range(n): a=2*pi*i/n; rows.append([bm.verts.new((r*math.cos(a),r*math.sin(a),h)) for r,h in prof])
    for i in range(n):
        for j in range(len(prof)-1): bm.faces.new((rows[i][j],rows[(i+1)%n][j],rows[(i+1)%n][j+1],rows[i][j+1]))
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-5); o=obj(bm,m,grp)
    if axis=='x': move(o,ry=pi/2)
    if axis=='y': move(o,rx=-pi/2)
    return move(o,x,y,z,**k)
def tube(pts,r,m,seg=12,res=6,cyc=False,grp='body',smooth=True):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=1 if isinstance(r,(list,tuple)) else r; cu.bevel_resolution=max(1,seg//4); cu.use_fill_caps=True
    s=cu.splines.new('BEZIER' if smooth else 'POLY')
    P=s.bezier_points if smooth else s.points; P.add(len(pts)-1); s.use_cyclic_u=cyc
    for i,p in enumerate(pts):
        if smooth: P[i].co=p; P[i].handle_left_type=P[i].handle_right_type='AUTO'
        else: P[i].co=(*p,1)
        if isinstance(r,(list,tuple)): P[i].radius=r[i]
    cu.resolution_u=res; o=bpy.data.objects.new('t',cu); C.scene.collection.objects.link(o); d=C.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(d)); bpy.data.objects.remove(o); me.materials.clear(); me.materials.append(mat(m)); n=bpy.data.objects.new(m,me); C.scene.collection.objects.link(n); n['g']=grp; return n
def arc(cy,cz,r,a0,a1,n=18): return [(cy+r*math.cos(a0+(a1-a0)*i/n),cz+r*math.sin(a0+(a1-a0)*i/n)) for i in range(n+1)]
def wheel(R,W,rim,style='steel',lug=.012,blocks=30,grp='wheel',paint='rim'):
    """wheel at the origin, axis x; +x is the outer side"""
    s=R-rim; h=W/2; t=R-lug
    prof=[(rim-.012,-h*.74),(rim+.006,-h*.86),(rim+s*.22,-h*.97),(rim+s*.52,-h*1.0),(t-.035,-h*.95),(t-.012,-h*.87),(t,-h*.74),(t+.001,-h*.3),(t+.001,h*.3),(t,h*.74),(t-.012,h*.87),(t-.035,h*.95),(rim+s*.52,h*1.0),(rim+s*.22,h*.97),(rim+.006,h*.86),(rim-.012,h*.74)]
    o=[spin(prof,'tyre',56,grp=grp)]
    for rr in (.3,.62): o.append(spin([(rim+s*rr-.004,h*.98),(rim+s*rr,h*1.012),(rim+s*rr+.004,h*.98)],'tyre',56,grp=grp))
    pitch=2*pi/blocks; bl=R*pitch
    for i in range(blocks):
        a=i*pitch
        for x,w,off,sk in ((-h*.76,h*.42,0,.12),(-h*.26,h*.38,.5,-.25),(h*.26,h*.38,0,.25),(h*.76,h*.42,.5,-.12)):
            b=box(0,0,0,w,bl*.72,lug*2,'tyre',.003,1,grp=grp); move(b,x=x,rz=sk); move(b,z=R-lug*.98); move(b,rx=a+off*pitch); o.append(b)
    r=rim; hh=h*.8
    o.append(spin([(r+.004,-hh),(r-.004,-hh*1.02),(r-.014,-hh*.92),(r-.03,-hh*.6),(r-.035,0),(r-.03,hh*.6),(r-.014,hh*.92),(r-.004,hh*1.02),(r+.004,hh)],paint,48,grp=grp)) # barrel
    if style=='steel':
        d=spin([(0,h*.34),(r*.3,h*.34),(r*.36,h*.42),(r*.52,h*.44),(r*.66,h*.3),(r*.86,h*.18),(r-.02,h*.2),(r-.02,h*.12),(r*.84,h*.1),(r*.64,h*.2),(r*.5,h*.34),(r*.3,h*.26),(0,h*.26)],paint,48,grp=grp)
        for i in range(10): d=cut(d,cyl(0,0,0,.024,.3,'cut',n=14,b=0)) if 0 else d
        T=[]
        for i in range(8):
            c=cyl(0,0,0,r*.1,.5,'cut',n=16,b=0); move(c,z=r*.74,s=(1,1.35,1)); move(c,rx=i*pi/4); T.append(c)
        cut(d,*T); o.append(d)
        o.append(spin([(0,h*.62),(r*.13,h*.62),(r*.17,h*.56),(r*.18,h*.3)],'dark',28,grp=grp))
    else:
        n={'five':5,'six':6}[style]; o.append(spin([(0,h*.5),(r*.17,h*.5),(r*.24,h*.42),(r*.26,h*.1),(0,h*.1)],paint,36,grp=grp)); o.append(spin([(0,h*.56),(r*.1,h*.56),(r*.13,h*.49)],'dark',24,grp=grp))
        for i in range(n):
            for q in (-1,1):
                sp=loft([(r*.16,[(0,h*.12),(.02,h*.14),(.021,h*.36),(.012,h*.44),(0,h*.44)]),(r*.55,[(0,h*.2),(.016,h*.22),(.017,h*.46),(.01,h*.54),(0,h*.54)]),(r-.018,[(0,h*.3),(.018,h*.32),(.019,h*.58),(.01,h*.66),(0,h*.66)])],paint,1,grp=grp)
                move(sp,x=q*r*.1,rz=q*-.13); move(sp,ry=pi/2); move(sp,s=(1,1,1)); move(sp,rx=i*2*pi/n); o.append(sp)
    for i in range(5 if style!='steel' else 6):
        a=i*2*pi/(5 if style!='steel' else 6); o.append(cyl(h*(.46 if style=='steel' else .5),math.cos(a)*r*(.42 if style=='steel' else .17),math.sin(a)*r*(.42 if style=='steel' else .17),.011,.03,'chrome',n=6,b=.002,grp=grp))
    o.append(spin([(0,-h*.2),(r*.72,-h*.2),(r*.72,-h*.28),(0,-h*.28)],'disc',40,grp=grp))
    return o
def finish(path,angle=32):
    by={}
    for o in list(C.scene.objects):
        if o.type!='MESH': continue
        for p in o.data.polygons: p.use_smooth=True
        by.setdefault((o['g'],o.data.materials[0].name),[]).append(o)
    par={}; tot=0
    for (g,m),l in by.items():
        bpy.ops.object.select_all(action='DESELECT'); 
        for o in l: o.select_set(True)
        C.view_layer.objects.active=l[0]
        if len(l)>1: bpy.ops.object.join()
        o=l[0]; bm=bmesh.new(); bm.from_mesh(o.data)
        for e in bm.edges: e.smooth=len(e.link_faces)==2 and e.calc_face_angle(9)<math.radians(angle)
        bm.to_mesh(o.data); bm.free(); mod(o,'WEIGHTED_NORMAL',keep_sharp=True,weight=60); bake(o)
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        for a in [a.name for a in o.data.attributes if a.name.startswith(('crease','bevel'))]: o.data.attributes.remove(o.data.attributes[a])
        if g not in par: e=bpy.data.objects.new(g,None); C.scene.collection.objects.link(e); par[g]=e
        o.parent=par[g]; o.name=g+'_'+m; n=sum(len(p.vertices)-2 for p in o.data.polygons); tot+=n
    for g,e in par.items(): e.name=g
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_yup=True,export_apply=False,export_animations=False,export_materials='EXPORT')
    print(path,'triangles',tot)

def sweep(path,sec,m,grp='body',ends=True):
    """path [(y,z)], sec [(x, height off the path)] or a function of 0..1 giving one"""
    bm=bmesh.new(); rows=[]; n=len(path); V=[Vector(p) for p in path]
    for i,p in enumerate(V):
        t=(V[min(i+1,n-1)]-V[max(i-1,0)]).normalized(); q=Vector((-t.y,t.x)); s=sec(i/(n-1)) if callable(sec) else sec; rows.append([bm.verts.new((x,p.x+q.x*h,p.y+q.y*h)) for x,h in s])
    k=len(rows[0])
    for a,b in zip(rows,rows[1:]):
        for i in range(k): bm.faces.new((a[i],a[(i+1)%k],b[(i+1)%k],b[i]))
    if ends: bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    return obj(bm,m,grp)
def ell(y,cx,cz,w,h,p=2.6,n=7,zt=1.0):
    """half of a rounded section, from bottom middle to top middle"""
    o=[]
    for i in range(n):
        a=-pi/2+pi*i/(n-1); c,s=math.cos(a),math.sin(a); o.append((0 if i in(0,n-1) else w*abs(c)**(2/p),cz+h*(abs(s)**(2/p))*(1 if s>0 else -1)*(zt if s>0 else 1)))
    return (y,o)
