"""Cycle rickshaw of Mymensingh. python rickshaw.py out.npz [far]"""
import sys; from dump import *
FAR=len(sys.argv)>2; reset(); S=lambda a,b:b if FAR else a; random=np.random.default_rng(4)
RW=.355; FY,RY=1.02,-.75; TR=.495
# --------------------------------------------- wheels: one front, one rear, both at the origin
def bikewheel(grp,hub):
    n=S(44,20); r=.0185; prof=[(RW-r+r*math.cos(a),r*math.sin(a)) for a in [(-150+300*i/S(10,5))/57.3 for i in range(S(11,6))]]; spin(prof,'tyre',n,grp=grp)
    spin([(.330,-.015),(.322,-.0165),(.313,-.012),(.308,0),(.313,.012),(.322,.0165),(.330,.015)],'chrome',n,grp=grp)
    spin([(0,-hub),(.012,-hub),(.013,-hub+.012),(.030,-hub+.016),(.031,-hub+.024),(.015,-hub+.03),(.016,0),(.015,hub-.03),(.031,hub-.024),(.030,hub-.016),(.013,hub-.012),(.012,hub),(0,hub)],'iron',S(14,6),grp=grp)
    k=S(36,14)
    for i in range(k):
        q=1 if i%2 else -1; a=i*2*pi/k; b=a+(.42 if i%4<2 else -.42); cyl_=tube([(q*(hub-.02),math.sin(b)*.028,math.cos(b)*.028),(q*.004,math.sin(a)*.312,math.cos(a)*.312)],S(.0014,.0022),'spoke',4,1,grp=grp,smooth=False)
bikewheel('wheelf',.05); bikewheel('wheel',.055)
# --------------------------------------------- the front half of a heavy bicycle; what turns with the bars is measured from the steering axis
P0=Vector((0,.745,.90)); ax=Vector((0,FY-.062-.745,.355-.90)).normalized()
def st(*p): return tuple(p)
G='steer'
for q in (-1,1):
    tube([(q*.045,.835,.735),(q*.047,.875,.62),(q*.052,.935,.47),(q*.056,FY,.355)],[.0135,.0135,.012,.009],'black',S(10,5),S(5,2),grp=G)
    tube([(q*.058,FY,.357),(q*.05,.90,.72),(q*.035,.768,.93)],.0058,'iron',S(6,4),1,grp=G,smooth=False)
    if not FAR: cyl(q*.062,FY,.355,.011,.016,'iron',n=8,b=.002,grp=G)
box(0,.835,.742,.115,.05,.026,'iron',.008,1,grp=G); tube([(0,.79,.80),(0,.722,1.0)],.0125,'chrome',S(12,6),1,grp=G,smooth=False)
tube([(-.285,.44,1.035),(-.27,.56,1.045),(-.17,.69,1.0),(-.05,.725,1.0),(.05,.725,1.0),(.17,.69,1.0),(.27,.56,1.045),(.285,.44,1.035)],.0112,'chrome',S(10,5),S(5,2),grp=G)
for q in (-1,1):
    tube([(q*.284,.425,1.034),(q*.273,.54,1.044)],.0165,'rubber',S(12,6),1,grp=G,smooth=False)
    if not FAR: tube([(q*.20,.68,1.005),(q*.235,.67,.985),(q*.262,.58,.985),(q*.275,.47,.985)],[.005,.006,.0045,.004],'chrome',6,4,grp=G); tube([(q*.17,.70,.99),(q*.08,.80,.95),(q*.03,.83,.80),(q*.02,.85,.70)],.003,'rubber',5,4,grp=G)
for x,y,z in ((-.10,.745,1.04),(-.155,.735,1.03))[:S(2,1)]: spin([(0,.030),(.016,.027),(.028,.014),(.031,0),(.029,-.004),(0,-.004)],'chrome',S(18,8),'y',grp=G,x=x,y=y,z=z,rx=-pi/2+.0); 
fs=[(-.034,-.016),(-.030,.003),(-.014,.011),(0,.013),(.014,.011),(.030,.003),(.034,-.016)]
def guard(cy,cz,r,a0,a1,n,sec,m,x=0,grp='body'):
    rows=[]
    for i in range(n+1): a=a0+(a1-a0)*i/n; rows.append([(x+sx,cy+math.cos(a)*(r+h),cz+math.sin(a)*(r+h)) for sx,h in sec])
    return thick(sheet(rows,m,grp),.0025)
guard(FY,.355,.383,.35,2.95,S(18,8),fs,'mudf',grp=G)
if not FAR:
    for q in (-1,1): tube([(q*.05,FY,.35),(q*.033,FY-.30,.20)],.003,'iron',5,1,grp=G,smooth=False)
# frame
T=lambda a,b,r,m='black',**k:tube([a,b],r,m,S(12,6),1,smooth=False,**k)
HT,HB=(0,.735,.935),(0,.812,.745); T(HT,HB,.021); 
for p in (HT,HB): 
    if not FAR: cyl(0,p[1],p[2],.025,.02,'iron',axis='z',n=16,b=.003,rx=.0)
BB=(0,.32,.315); SL=(0,.165,.865); T((0,.742,.915),(0,.165,.865+.0),.0145); T((0,.758,.862),(0,.182,.80),.0145); T((0,.80,.775),BB,.0165); T(BB,SL,.0155); T((0,.17,.84),(0,.152,.925),.0125,'chrome')
if not FAR:
    for p in ((0,.742,.915),(0,.758,.862),(0,.80,.775),(0,.172,.852)): cyl(*p,.0225,.045,'black',axis='z',n=14,b=.004)
for q in (-1,1): T((q*.02,.168,.85),(q*.115,-.02,.435),.009)
cyl(0,*BB[1:],.027,.075,'iron',n=S(16,8))
# saddle with springs
sd=loft([(.005,[(0,.955),(.09,.958),(.108,.975),(.085,.992),(0,.985)]),(.07,[(0,.95),(.085,.952),(.10,.968),(.075,.985),(0,.978)]),(.15,[(0,.948),(.045,.948),(.055,.962),(.04,.976),(0,.976)]),(.24,[(0,.948),(.022,.948),(.028,.962),(.02,.978),(0,.984)]),(.285,[(0,.952),(.012,.954),(.016,.964),(.01,.974),(0,.976)])],'saddle',S(2,1))
if not FAR:
    for q in (-1,1):
        tube([(q*.062+.012*math.cos(i*.9),.035+.012*math.sin(i*.9),.905+i*.00125) for i in range(40)],.0025,'chrome',5,1,smooth=False); T((q*.062,.035,.905),(q*.012,.15,.915),.004,'iron')
    T((-.062,.035,.905),(.062,.035,.905),.004,'iron')
# cranks (turn round the bottom bracket)
c=spin([(.080,.030),(.0935,.030),(.0935,.034),(.080,.034),(.080,.030)],'iron',S(36,14),grp='crank'); 
for i in range(S(5,3)): box(0,0,0,.004,.012,.07,'iron',.001,1,grp='crank').data.transform(Matrix.Rotation(i*2*pi/S(5,3),4,'X')@Matrix.Translation((.032,0,.045)))
if not FAR:
    for i in range(36): box(0,0,0,.003,.006,.008,'iron',0,grp='crank').data.transform(Matrix.Rotation(i*pi/18,4,'X')@Matrix.Translation((.032,0,.0965)))
for q in (-1,1): tube([(q*.045,0,0),(q*.052,0,-q*.165)],.0085,'chrome',S(8,5),1,grp='crank',smooth=False)
cyl(0,0,0,.012,.11,'iron',n=S(10,6),grp='crank')
for q in (1,): # one pedal at the origin, used twice
    for s in (-1,1): box(0,s*.034,0,.088,.018,.022,'rubber',.004,1,grp='pedal')
    box(0,0,0,.082,.06,.006,'iron',.001,1,grp='pedal'); cyl(0,0,0,.007,.11,'iron',n=8,b=0,grp='pedal')
# chain: over the big wheel to the sprocket on the axle
CX=.032; top=[(CX,.32,.315+.093),(CX,RY,.355+.045)]; bot=[(CX,.32,.315-.093),(CX,RY,.355-.045)]
for a in (top,bot):
    L=(Vector(a[1])-Vector(a[0])); n=S(58,1); 
    for i in range(n):
        if FAR: T(a[0],a[1],.004,'iron'); break
        p=Vector(a[0])+L*(i+.5)/n; b=box(0,0,0,.004 if i%2 else .0075,L.length/n*1.12,.0085,'iron',0); b.data.transform(Matrix.Translation(p)@Matrix.Rotation(math.atan2(L.z,-L.y),4,'X').inverted())
# --------------------------------------------- undercarriage
for q in (-1,1):
    T((q*.03,.30,.33),(q*.115,-.02,.40),.0125); T((q*.115,-.02,.40),(q*.27,RY-.16,.45),.0145)
    for i in range(S(4,1)): sweep([(RY+(t-.5)*(.62-.11*i),.428-.012*i-.0+.045*(1-(2*t-1)**2)*-.8+.02) for t in np.linspace(0,1,S(9,4))],[(q*.30-.018,-.005),(q*.30+.018,-.005),(q*.30+.018,.005),(q*.30-.018,.005)],'iron')
    box(q*.30,RY,.385,.06,.085,.055,'iron',.01,1)
    for y in (RY-.30,RY+.30): T((q*.30,y,.43),(q*.30,y,.50),.009,'iron')
cyl(0,RY,.355,.0165,.92,'iron',n=S(14,6)); spin([(0,-.004),(.047,-.004),(.047,.004),(0,.004)],'iron',S(20,8),x=.032,y=RY,z=.355); cyl(.0,RY,.355,.028,.06,'iron',n=S(14,6))
# --------------------------------------------- the body
FLZ=.485; W=.375
for i in range(S(5,1)): box(0,-.115 if FAR else .035-.066*i,FLZ,2*W-.02,.33 if FAR else .062,.022,'wood',.004,1)
for y in (.05,-.28,-.62,-.90): box(0,y,FLZ-.028,2*W-.01,.035,.04,'wood',.004,1)
side=[(.085,.475),(.085,.555),(.03,.585),(-.05,.60),(-.13,.645),(-.20,.73),(-.255,.83),(-.29,.905),(-.33,.945),(-.40,.965),(-.62,.975),(-.88,.985),(-.90,.975),(-.90,.465),(-.86,.455),(.05,.455)]
for q in (-1,1): poly(rnd(side,.02,3),q*W,q*(W+.022),'sidep',r=S(.004,0)); 
for q in (-1,1): box(q*(W+.011),-.43,.45,.028,1.0,.075,'strip',.005,1)
box(0,-.295,.63,2*W-.004,.018,.27,'birds',.003,1); box(0,-.60,.755,2*W-.004,.60,.014,'wood',.002,1)
def cushion(x,y,z,w,d,h,m,r=.03,puff=.012,**k):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(w,d,h),verts=bm.verts); bmesh.ops.subdivide_edges(bm,edges=bm.edges,cuts=S(9,3),use_grid_fill=True)
    for v in bm.verts:
        a,b,c=v.co.x/w*2,v.co.y/d*2,v.co.z/h*2; e=(1-a**4)*(1-b**4)*(1-c**4)
        for i,(t,u) in enumerate(((a,(b,c)),(b,(a,c)),(c,(a,b)))):
            if abs(t)>.999: v.co[i]+=math.copysign(puff*(1-u[0]**4)*(1-u[1]**4)*(1+.25*math.sin(a*9+c*4)*math.sin(b*7)),t)
    o=obj(bm,m); mod(o,'BEVEL',width=r,segments=S(3,1),limit_method='ANGLE',angle_limit=1.0); bake(o); return move(o,x,y,z,**k)
cushion(0,-.505,.825,.70,.43,.115,'vinyl',.03,.016); cushion(0,-.775,1.045,.68,.095,.36,'quilt',.03,.014,rx=.16)
for q in (-1,1): cushion(q*.352,-.50,.945,.062,.40,.085,'vinyl',.026,.006)
box(0,-.905,.80,2*W+.03,.014,.0,'back',0) if 0 else None
bk=[(-.385,.60),(.385,.60),(.385,1.06)]+[(.385*math.cos(a),1.06+.075*math.sin(a)) for a in np.linspace(0,pi,S(17,7))]+[(-.385,1.06)]
bb=poly(bk,-.912,-.926,'back','xz',r=0); 
ed=[(p[0],-.925,p[1]) for p in bk[2:]]; tube(ed,.007,'chrome',S(6,4),1,smooth=False)
box(0,-.94,.555,.80,.045,.105,'bump',.006,1); box(0,-.90,.50,.72,.05,.05,'wood',.005,1)
# rear mudguards
ms=[(-.072,-.03),(-.070,-.004),(-.05,.013),(-.02,.022),(.012,.022),(.045,.013),(.066,-.004),(.068,-.035)]
for q in (-1,1):
    guard(RY,.355,.392,-.12,2.72,S(20,8),[(x*q,h) for x,h in ms],'mudr',x=q*TR)
    if not FAR:
        for a in (.25,1.5,2.5): T((q*(TR-.07),RY+math.cos(a)*.39,.355+math.sin(a)*.39),(q*(W+.02),RY+math.cos(a)*.34,.50+math.sin(a)*.24),.005,'iron')
# --------------------------------------------- the hood: five hoops that fan out of one hinge at each side
HN=[(-.10,1.70,-.44,.90),(-.30,1.735,-.505,.89),(-.52,1.735,-.56,.885),(-.74,1.70,-.615,.89),(-.93,1.60,-.68,.90)]; HW=.445; NU=S(40,16)
def hoop(i,u,o=0):
    """u 0..1 along the arch from the left hinge over the top to the right one; between hoops the cloth sinks a little"""
    k=min(int(i),3); f=i-k; t=[HN[k][j]*(1-f)+HN[k+1][j]*f for j in range(4)]; sag=.009*math.sin(f*pi)*math.sin(pi*u)**.5; a=pi*(1-u); c,s=math.cos(a),math.sin(a); X=(HW+o-sag*.6)*math.copysign(abs(c)**.62,c); h=abs(s)**.80; H=Vector((0,t[0]-t[2],t[1]-t[3])); L=H.length+o-sag; e=H.normalized(); return Vector((X,t[2]+e.y*L*h,t[3]+e.z*L*h))
U0,U1=.075,.925
def arch(i,a,b,n,o=0): return [tuple(hoop(i,a+(b-a)*j/n,o)) for j in range(n+1)]
nv=S(16,4); cloth=[arch(4*j/nv,U0,U1,NU,.012) for j in range(nv+1)]; out(sheet(cloth,'hood')); out(sheet([arch(4*j/S(8,4),U0+.004,U1-.004,NU,.004) for j in range(S(9,5))],'lining'),-1)
for i in range(5):
    tube(arch(i,.0,1.,S(44,16),-.008),.0095,'bamboo',S(8,5),1,smooth=False)
for q in (-1,1):
    cyl(q*.452,-.56,.885,.022,.03,'iron',n=S(14,6)); tube([(q*.41,-.56,.885),(q*.41,-.56,.80)],.012,'iron',S(8,5),1,smooth=False); box(q*.405,-.56,.86,.03,.30,.035,'wood',.005,1)
    if not FAR: tube([tuple(hoop(0,.10 if q<0 else .90,.006)),tuple(hoop(1.9,.055 if q<0 else .945,.02)),tuple(hoop(4,.09 if q<0 else .91,.006))],.005,'iron',6,1,smooth=False)
# the back of the hood hangs down behind the seat
ns=S(24,10); nr=S(8,3); rows=[]
for r in range(nr+1):
    f=r/nr; row=[]
    for j in range(ns+1):
        u=.10+.80*j/ns; p=hoop(4,u,.012); zb=1.11; z=p.z+(min(zb,p.z)-p.z)*f; y=p.y-(.03*math.sin(pi*f*.5))*math.sin(pi*j/ns)**.5+(-.955-p.y)*f*.55*(1 if p.z>zb else 0); row.append((p.x*(1-.05*f),y,z))
    rows.append(row)
out(sheet(rows,'hoodb')); rb=[[(x*.985,y+.006,z) for x,y,z in rows[-1]],[(x*.95,-.905,1.0) for x,y,z in rows[-1]]]; out(sheet(rb,'lining'))
out(sheet([[(x*.99,y+.010,z) for x,y,z in r] for r in rows],'lining'),-1)
# scalloped trims
def trim(line,down,h,w,m='trim'):
    """little half rounds hanging from a line"""
    L=[0]; [L.append(L[-1]+(Vector(b)-Vector(a)).length) for a,b in zip(line,line[1:])]; tot=L[-1]; n=max(3,round(tot/w)); k=S(5,2); at=lambda s:Vector([np.interp(s,L,[p[i] for p in line]) for i in range(3)]); bm=bmesh.new(); UL=bm.loops.layers.uv.new('p')
    for i in range(n):
        a=[bm.verts.new(at(tot*(i+j/k)/n)+down(at(tot*(i+j/k)/n))*-.012) for j in range(k+1)]; b=[bm.verts.new(at(tot*(i+j/k)/n)+down(at(tot*(i+j/k)/n))*(h*(.45+.55*math.sin(pi*j/k)))) for j in range(k+1)]
        for j in range(k):
            f=bm.faces.new((a[j],a[j+1],b[j+1],b[j]))
            for l,c in zip(f.loops,((j,0),(j+1,0),(j+1,1),(j,1))): l[UL].uv=(i%8+c[0]/k,c[1])
    me=bpy.data.meshes.new(m); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o=bpy.data.objects.new(m,me); C.scene.collection.objects.link(o); o['g']='body'; out(o)
out_=0; trim(arch(0,U0,U1,S(60,20),.014),lambda p:((Vector((0,p.y,1.22))-p).normalized()*.75+Vector((0,.45,0))),.042,.042)
for q,u in ((-1,U0),(1,U1)): trim([tuple(hoop(4*j/12,u,.014)) for j in range(13)],lambda p:Vector((0,0,-1)),.035,.042)
trim([(x,y-.004,z) for x,y,z in rows[-1]],lambda p:Vector((0,-.1,-1)),.038,.042)
dump(sys.argv[1])
