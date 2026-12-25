"""Writes every object of the Blender scene as plain triangles: position, normal, material name, group (part that moves)."""
import sys,os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','vehicles'))
from kit import *
import numpy as np
def sheet(rows,m,grp='body',close=False):
    """a cloth or tin surface from rows of points"""
    bm=bmesh.new(); R=[[bm.verts.new(p) for p in r] for r in rows]
    for a,b in zip(R,R[1:]):
        n=len(a)
        for i in range(n if close else n-1): bm.faces.new((a[i],a[(i+1)%n],b[(i+1)%n],b[i]))
    L=bm.loops.layers.uv.new('p'); W={v:(i/max(1,len(R[0])-1),j/max(1,len(R)-1)) for j,r in enumerate(R) for i,v in enumerate(r)}
    for f in bm.faces:
        for l in f.loops: l[L].uv=W[l.vert]
    me=bpy.data.meshes.new(m); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o=bpy.data.objects.new(m,me); C.scene.collection.objects.link(o); o['g']=grp; return o
def out(o,s=1,c=(0,-.5,1.15)):
    """turn the faces of a single cloth away from c (or towards it)"""
    bm=bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median()-Vector(c))*s<0: f.normal_flip()
    bm.to_mesh(o.data); bm.free(); return o
def thick(o,t): mod(o,'SOLIDIFY',thickness=t,offset=0); return bake(o)
def dump(path,angle=38,flat=()):
    P,N,F,M,G,U=[],[],[],[],[],[]; mats,grps=[],[]; k=0
    for o in list(C.scene.objects):
        if o.type!='MESH' or not len(o.data.polygons): continue
        me=o.data; m=me.materials[0].name; g=o['g']
        for p in me.polygons: p.use_smooth=m not in flat
        bm=bmesh.new(); bm.from_mesh(me)
        for e in bm.edges: e.smooth=not(len(e.link_faces)==2 and e.calc_face_angle(0)>math.radians(angle))
        bm.to_mesh(me); bm.free(); mod(o,'WEIGHTED_NORMAL',keep_sharp=True,weight=60); bake(o); me=o.data; me.calc_loop_triangles()
        co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); ln=np.array([tuple(v.vector) for v in me.corner_normals]); vi=np.zeros(len(me.loops),int); me.loops.foreach_get('vertex_index',vi)
        t=np.array([tuple(t.loops) for t in me.loop_triangles]); lo=t.ravel(); p=co[vi[lo]]; n=ln[lo]; uv=np.zeros(len(me.loops)*2)
        if 'p' in me.uv_layers: me.uv_layers['p'].data.foreach_get('uv',uv)
        uv=uv.reshape(-1,2)[lo]; key=np.round(np.c_[p*2e4,n*50,uv*4000]).astype(np.int64); u,a,b=np.unique(key,axis=0,return_index=True,return_inverse=True); b=b.ravel()
        if m not in mats: mats.append(m)
        if g not in grps: grps.append(g)
        P.append(p[a]); N.append(n[a]); U.append(uv[a]); F.append(b.reshape(-1,3)+k); k+=len(a); M.append(np.full(len(t),mats.index(m))); G.append(np.full(len(t),grps.index(g)))
    # x right, y forward, z up  ->  the game: x right, y up, -z forward
    q=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1); P,N,F,M,G=q(np.concatenate(P)),q(np.concatenate(N)),np.concatenate(F),np.concatenate(M),np.concatenate(G)
    np.savez(path,U=np.concatenate(U),P=P,N=N,F=F,M=M,G=G,mats=mats,grps=grps); print(path,'triangles',len(F),{g:int((G==i).sum()) for i,g in enumerate(grps)}); print({m:int((M==i).sum()) for i,m in enumerate(mats)})
