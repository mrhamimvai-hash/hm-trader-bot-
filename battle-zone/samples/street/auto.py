"""Battery auto (easy bike), measured from its photographs. python auto.py out.npz [far]"""
import sys; from dump import *
FAR=len(sys.argv)>2; reset(); S=lambda a,b:b if FAR else a
Y=lambda px:(1000-px)/640; Z=lambda py:(1095-py)/640; T=lambda a,b,r,m='chrome',**k:tube([a,b],r,m,S(12,6),1,smooth=False,**k)
# --------------------------------------------- wheels at the origin, +x is the outside
def wheel_(grp,R,W,front):
    n=S(44,18); h=W/2; rim=R*.62; pr=[(rim-.004,-h*.7),(rim+.006,-h*.86),(rim+(R-rim)*.45,-h),(R-.022,-h*.93),(R-.006,-h*.78),(R,-h*.55),(R,h*.55),(R-.006,h*.78),(R-.022,h*.93),(rim+(R-rim)*.45,h),(rim+.006,h*.86),(rim-.004,h*.7)]
    spin(pr,'tyre',n,grp=grp)
    if front:
        for q in (-1,1): spin([(rim,q*h*.72),(rim-.008,q*h*.66),(rim-.014,q*h*.40),(rim*.80,q*h*.36),(rim*.62,q*h*.62),(rim*.34,q*h*.74),(rim*.16,q*h*.80),(0,q*h*.82)],'disc',S(40,16),grp=grp)
    else: spin([(rim,h*.72),(rim-.008,h*.64),(rim-.016,h*.30),(rim*.80,h*.26),(rim*.60,h*.44),(rim*.36,h*.40),(rim*.22,h*.42),(rim*.20,h*.66),(rim*.12,h*.72),(0,h*.72)],'disc',S(40,16),grp=grp); spin([(rim,-h*.72),(rim-.012,-h*.3),(rim*.5,-h*.1),(rim*.45,-h*.9),(0,-h*.9)],'under',S(24,12),grp=grp)
wheel_('wheelf',.234,.105,1); wheel_('wheel',.238,.12,0)
FY,FZ=Y(222),.234; RY,RZ=Y(1668),.238
# --------------------------------------------- what turns with the bars
hd=Vector((0,Y(318),Z(735))); G='steer'
for q in (-1,1):
    a=Vector((q*.082,FY,FZ)); b=Vector((q*.085,Y(318),Z(730))); d=b-a
    tube([a,a+d*.52],.0165,'chrome',S(12,6),1,grp=G,smooth=False); tube([a+d*.50,a+d*1.02],.0235,'under',S(12,6),1,grp=G,smooth=False)
    if not FAR:
        for i in range(9): p=a+d*(.53+.05*i); tube([p,p+d*.018],.0305,'plastic',14,1,grp=G,smooth=False)
    cyl(q*.088,FY,FZ,.03,.03,'iron',n=S(16,8),grp=G)
cyl(0,FY,FZ,.012,.22,'iron',n=S(10,6),grp=G)
sec=[(-.082,-.05),(-.078,-.012),(-.055,.010),(-.02,.018),(.02,.018),(.055,.010),(.078,-.012),(.082,-.05)]; rows=[]
for i in range(S(17,8)): a=.05+(2.62-.05)*i/S(16,7); rows.append([(x,FY-.012+math.cos(a)*(.268+h+.02*math.cos(a)),FZ+.018+math.sin(a)*(.262+h)) for x,h in sec])
thick(sheet(rows,'plastic',G),.004)
T((0,Y(330),Z(720)),(0,Y(395),Z(430)),.018,'under',grp=G); tube([(-.27,Y(515),Z(437)),(-.20,Y(460),Z(432)),(-.08,Y(405),Z(428)),(.08,Y(405),Z(428)),(.20,Y(460),Z(432)),(.27,Y(515),Z(437))],.011,'iron',S(10,5),4,grp=G)
for q in (-1,1): T((q*.275,Y(522),Z(437)),(q*.212,Y(465),Z(433)),.0175,'plastic',grp=G); box(q*.19,Y(452),Z(432),.05,.04,.045,'plastic',.01,1,grp=G)
cushion_=box(0,Y(392),Z(425),.20,.07,.09,'plastic',.02,S(2,1),grp=G)
# --------------------------------------------- the front: one bent sheet; for each height its foremost point and where it ends at the side
prof=[(935,392,540,.485),(860,330,528,.498),(800,300,512,.503),(740,275,498,.507),(690,259,484,.510),(610,246,468,.512),(550,246,455,.512),(500,254,444,.510),(462,277,436,.507),(400,312,438,.502),(330,352,450,.496),(260,392,472,.488),(200,427,500,.478),(150,458,535,.466),(110,482,575,.452),(84,503,615,.436)]
def ring(py,f0,s0,w,o=0,n=S(28,14)):
    out_=[]
    for i in range(n+1):
        a=pi*i/n; c,s=math.cos(a),math.sin(a); e=.34 if py>470 else .30; x=(w-o)*math.copysign(abs(c)**e,c); y=Y(s0)+(Y(f0)-o-Y(s0))*abs(s)**.62; out_.append((x,y,Z(py)))
    return out_
def dense(pr,k):
    o=[]
    for a,b in zip(pr,pr[1:]): o+=[tuple(a[j]+(b[j]-a[j])*i/k for j in range(4)) for i in range(k)]
    return o+[pr[-1]]
PR=dense(prof,S(2,1)); A=[ring(*p) for p in PR]; B=[ring(*p,.018) for p in PR]
def shell(A,B,m):
    bm=bmesh.new(); a=[[bm.verts.new(p) for p in r] for r in A]; b=[[bm.verts.new(p) for p in r] for r in B]; n=len(a[0]); k=len(a)
    for i in range(k-1):
        for j in range(n-1): bm.faces.new((a[i][j],a[i][j+1],a[i+1][j+1],a[i+1][j])); bm.faces.new((b[i][j+1],b[i][j],b[i+1][j],b[i+1][j+1]))
        bm.faces.new((a[i+1][0],b[i+1][0],b[i][0],a[i][0])); bm.faces.new((a[i][-1],b[i][-1],b[i+1][-1],a[i+1][-1]))
    for j in range(n-1): bm.faces.new((a[0][j+1],a[0][j],b[0][j],b[0][j+1])); bm.faces.new((a[-1][j],a[-1][j+1],b[-1][j+1],b[-1][j]))
    return obj(bm,m)
FX=lambda px:(px-1024)/663; FZ_=lambda py:(1113-py)/663 # the photograph of the front
cab=shell(A,B,'front')
win=rnd([(FX(778),FZ_(425)),(FX(1284),FZ_(425)),(FX(1262),FZ_(88)),(FX(786),FZ_(88))],[.05,.05,.05,.05],S(6,3)); win=[(x*.985,z) for x,z in win]
arch_=rnd([(FX(874),-.2),(FX(1180),-.2),(FX(1178),FZ_(860)),(FX(1140),FZ_(722)),(FX(916),FZ_(722)),(FX(880),FZ_(860))],[.01,.01,.12,.10,.10,.12],S(6,3))
glass0=cab.copy(); 
cut(cab,poly(win,.40,1.6,'cut','xz')); cut(cab,poly(arch_,.80,1.6,'cut','xz'))
A2=[ring(*p,.007) for p in PR]; B2=[ring(*p,.012) for p in PR]; g_=shell(A2,B2,'glass'); m_=mod(g_,'BOOLEAN',object=None,operation='INTERSECT',solver='EXACT'); wt=poly([(x*1.01,z) for x,z in win],.40,1.6,'cut','xz'); m_.object=wt; bake(g_); bpy.data.objects.remove(wt); g_.data.materials.clear(); g_.data.materials.append(mat('glass')); [setattr(p,'material_index',0) for p in g_.data.polygons]
# rubber round the pane: the outline laid on the bent sheet
def front_y(x,z):
    py=1095-z*640; q=sorted(prof); i=max(0,min(len(q)-2,next((k for k,p in enumerate(q) if p[0]>py),len(q)-1)-1)); a,b=q[i],q[i+1]; f=(py-a[0])/(b[0]-a[0]); f0,s0,w=(a[j]+(b[j]-a[j])*f for j in (1,2,3)); e=.34 if py>470 else .30
    c=min(.9999,(abs(x)/w))**(1/e); s=math.sqrt(1-c*c); return Y(s0)+(Y(f0)-Y(s0))*s**.62
ro=[(x*1.012,front_y(x*1.012,z)+.002,z) for x,z in win]; tube(ro,.0125,'rubber',S(8,5),1,cyc=True,smooth=False)
wp=lambda px,py,o=.03:(FX(px),front_y(FX(px),FZ_(py))+o,FZ_(py)); T(wp(965,440,.02),wp(1062,330,.03),.006,'plastic'); T(wp(1062,330,.03),wp(1215,205,.022),.0065,'plastic'); T(wp(1010,390,.02),wp(1215,205,.012),.005,'rubber')
if not FAR: cyl(*wp(965,440,.015),.016,.03,'plastic',axis='y',n=12)
# lamps
for q in (-1,1):
    x=q*(.330); z=FZ_(562); y=front_y(x,z); nx=q*.42
    r_=spin([(.082,-.05),(.080,.012),(.074,.020),(.069,.014),(.069,.004)],'ring',S(32,14),'y',x=0,y=0,z=0); move(r_,x=x,y=y+.012,z=z,rz=-nx*.55); l_=spin([(.069,.006),(.055,.016),(.03,.022),(0,.024)],'lamp',S(28,12),'y'); move(l_,x=x,y=y+.012,z=z,rz=-nx*.55)
    # mirror
    mx=q*.635; T((q*.45,Y(500),Z(222)),(mx,Y(545),Z(226)),.007,'plastic'); m=box(0,0,0,.115,.035,.165,'plastic',.028,S(3,1)); move(m,x=mx,y=Y(552),z=Z(228),rz=q*-.12)
# --------------------------------------------- floor and frame
FL=Z(835)
for a,b,m in ((455,1130,'check'),(1125,1420,'check')): box(0,(Y(a)+Y(b))/2,FL-.012,1.0,Y(a)-Y(b),.024,m,.004,1)
for q in (-1,1): box(q*.505,(Y(530)+Y(800))/2,Z(883),.022,Y(530)-Y(800),.075,'sill',.004,1); box(q*.505,(Y(1130)+Y(1418))/2,Z(880),.022,Y(1130)-Y(1418),.075,'sill',.004,1); box(q*.497,(Y(800)+Y(1130))/2,Z(904),.025,Y(800)-Y(1130),.05,'under',.004,1); T((q*.40,Y(480),Z(938)),(q*.40,Y(1960),Z(938)),.022,'under')
for px in (560,800,1130,1420,1800): T((-.46,Y(px),Z(925)),(.46,Y(px),Z(925)),.016,'under')
box(0,Y(980),Z(935),.55,.42,.10,'under',.015,1)
T((-.44,RY,RZ),(.44,RY,RZ),.034,'under'); m=spin([(0,-.11),(.06,-.105),(.105,-.05),(.115,0),(.105,.05),(.06,.105),(0,.11)],'under',S(22,10),x=.02,y=RY,z=RZ)
for q in (-1,1):
    for i in range(S(4,1)): sweep([(RY+(t-.5)*(.66-.12*i),RZ+.075-.012*i-.045*(1-(2*t-1)**2)+.04) for t in np.linspace(0,1,S(9,4))],[(q*.33-.025,-.005),(q*.33+.025,-.005),(q*.33+.025,.005),(q*.33-.025,.005)],'under')
# driver's seat on its post
box(0,Y(712),Z(780),.24,.12,.32,'bodypl',.012,1)
def cushion(x,y,z,w,d,h,m,r=.03,puff=.012,**k):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(w,d,h),verts=bm.verts); bmesh.ops.subdivide_edges(bm,edges=bm.edges,cuts=S(8,3),use_grid_fill=True)
    for v in bm.verts:
        a,b,c=v.co.x/w*2,v.co.y/d*2,v.co.z/h*2
        for i,(t,u) in enumerate(((a,(b,c)),(b,(a,c)),(c,(a,b)))):
            if abs(t)>.999: v.co[i]+=math.copysign(puff*(1-u[0]**4)*(1-u[1]**4)*(1+.35*math.sin(a*8+c*3)*math.sin(b*5)),t)
    o=obj(bm,m); mod(o,'BEVEL',width=r,segments=S(3,1),limit_method='ANGLE',angle_limit=1.0); bake(o); return move(o,x,y,z,**k)
cushion(0,Y(708),Z(652),.36,.19,.10,'dseat',.035,.012)
# passenger bench in the middle
box(0,(Y(782)+Y(1128))/2,(Z(655)+Z(888))/2,1.03,Y(782)-Y(1128),Z(655)-Z(888),'side1',.012,S(2,1)); box(0,(Y(778)+Y(1130))/2,Z(652),1.045,Y(778)-Y(1130)+.01,.03,'bodypl',.006,1)
cushion(0,(Y(772)+Y(1110))/2,Z(612),1.02,.525,.115,'seat',.035,.012); cushion(0,Y(1012),Z(455),1.00,.165,.265,'seat',.035,.014,rx=.05)
for q in (-1,1):
    x=q*.49; T((x,Y(1088),Z(600)),(x,Y(1088),Z(365)),.013)
    tube([(q*.523,Y(812),Z(885)),(q*.523,Y(812),Z(625)),(q*.523,Y(815),Z(585)),(q*.523,Y(845),Z(538)),(q*.523,Y(895),Z(524)),(q*.523,Y(1075),Z(524))],.0155,'chrome',S(12,6),S(4,2)); T((q*.523,Y(818),Z(620)),(q*.523,Y(1070),Z(618)),.0125)
T((-.49,Y(1085),Z(368)),(.49,Y(1085),Z(368)),.013)
# --------------------------------------------- the rear body
rb=[(Y(1355),Z(605)),(Y(1355),Z(805)),(Y(1420),Z(868)),(Y(1420),Z(905)),(Y(1930),Z(885)),(Y(1930),Z(618)),(Y(1360),Z(605))]
body=poly([(Y(1352),Z(606)),(Y(1352),Z(885)),(Y(1930),Z(885)),(Y(1930),Z(626)),(Y(1500),Z(618))],-.42,.42,'bodypl')
bev(body,.012,S(2,1))
for q in (-1,1):
    o=[(Y(1500),Z(625)),(Y(1412),Z(872)),(Y(1452),Z(898))]+[(RY+math.cos(a)*.300,Z(935)+math.sin(a)*.290) for a in np.linspace(.18,pi-.18,S(18,8))]+[(Y(1930),Z(882)),(Y(1930),Z(625))]
    p=poly(o,q*.415,q*.535,'bodyside'); bev(p,.018,S(3,1),40)
    tube([(q*.537,RY+math.cos(a)*.300,Z(935)+math.sin(a)*.290) for a in np.linspace(.05,pi-.1,S(20,8))],.0135,'chrome',S(10,5),1,smooth=False)
    fl=[]; 
    for i in range(S(15,7)): a=.2+(pi-.4)*i/S(14,6); fl.append([(q*.538,RY+math.cos(a)*.345,Z(935)+math.sin(a)*.335),(q*.562,RY+math.cos(a)*.318,Z(935)+math.sin(a)*.306),(q*.558,RY+math.cos(a)*.302,Z(935)+math.sin(a)*.290)])
    out(sheet(fl,'bodyside'),1,(0,RY,.4)); box(q*.47,Y(1828),Z(955),.13,.006,.17,'rubber',.002,1,rx=.06)
rear=poly(rnd([(-.535,Z(628)),(.535,Z(628)),(.535,Z(912)),(-.535,Z(912))],.02,2),Y(1926),Y(1944),'rear','xz',r=.006)
box(0,Y(1936),Z(916),1.08,.05,.05,'rear',.008,1)
for q in (-1,1):
    lm=poly(rnd([(-.036,-.092),(.036,-.092),(.036,.092),(-.036,.092)],.034,4),0,.022,'tail','xz',r=S(.008,0)); move(lm,x=q*.440,y=Y(1944)-.022,z=Z(757))
    # guards of pipe at the corners
    for z in (Z(742),Z(812)): tube([(q*.36,Y(1944),z),(q*.365,Y(1985),z),(q*.40,Y(1994),z),(q*.55,Y(1994),z),(q*.585,Y(1975),z),(q*.585,Y(1900),z)],.0125,'chrome',S(10,5),S(3,1))
    T((q*.365,Y(1990),Z(742)),(q*.365,Y(1990),Z(885)),.0125); T((q*.578,Y(1986),Z(742)),(q*.578,Y(1986),Z(885)),.0125)
tube([(-.585,Y(1900),Z(885)),(-.585,Y(1975),Z(885)),(-.55,Y(1994),Z(885)),(.55,Y(1994),Z(885)),(.585,Y(1975),Z(885)),(.585,Y(1900),Z(885))],.0135,'chrome',S(10,5),S(3,1))
cushion(0,(Y(1362)+Y(1722))/2,Z(580),1.0,.56,.115,'seat',.035,.012); cushion(0,Y(1668),Z(442),1.0,.18,.255,'seat',.035,.014,rx=.05); cushion(0,Y(1838),Z(478),.98,.17,.33,'seat',.035,.014)
for q in (-1,1):
    x=q*.523; tube([(x,Y(1505),Z(625)),(x,Y(1507),Z(585)),(x,Y(1540),Z(530)),(x,Y(1585),Z(508)),(x,Y(1735),Z(508))],.0155,'chrome',S(12,6),S(4,2)); T((x,Y(1515),Z(590)),(x,Y(1735),Z(585)),.0125)
    tube([(x,Y(1925),Z(410)),(x,Y(1770),Z(410)),(x,Y(1756),Z(425)),(x,Y(1752),Z(585)),(x,Y(1770),Z(604)),(x,Y(1925),Z(604))],.0125,'chrome',S(10,5),S(2,1)); T((x,Y(1755),Z(516)),(x,Y(1925),Z(516)),.0125)
    # posts
    for px in (1105,1745,1925): T((x,Y(px),Z(1090 if 0 else (650 if px==1105 else 625))),(x,Y(px),Z(100)),.0185)
for z in (366,415,538,596): T((-.52,Y(1932),Z(z)),(.52,Y(1932),Z(z)),.0125)
# --------------------------------------------- roof of canvas over hoops
def roof(y,top,edge,w=.575):
    n=S(20,10); r=[]
    for i in range(n+1): a=pi*i/n; c,s=math.cos(a),math.sin(a); r.append((w*math.copysign(abs(c)**.42,c),y,edge+(top-edge)*abs(s)**.62))
    return r
rp=[(512,72,76,.40),(530,50,78,.455),(575,40,88,.50),(625,33,100,.545),(720,28,103,.572),(850,27,104,.575),(980,28.5,104,.573),(1105,26,104,.577),(1260,29.5,104,.574),(1420,27,104,.577),(1580,30.5,105,.574),(1745,29,106,.577),(1880,33,106,.576),(1925,42,107,.572),(1946,70,108,.565)]
rows=[]
for a,b in zip(rp,rp[1:]):
    for i in range(S(2,1)): f=i/S(2,1); rows.append(roof(Y(a[0]+(b[0]-a[0])*f),Z(a[1]+(b[1]-a[1])*f),Z(a[2]+(b[2]-a[2])*f),a[3]+(b[3]-a[3])*f))
rows.append(roof(Y(1950),Z(96),Z(108),.56)); out(sheet(rows,'roof'),1,(0,-.4,1.2)); out(sheet([[(x*.985,y*.997,z-.012) for x,y,z in r] for r in rows],'lining'),-1,(0,-.4,1.2))
for q in (-1,1): tube([(q*.545,Y(625),Z(104)),(q*.572,Y(720),Z(107)),(q*.577,Y(1105),Z(108)),(q*.577,Y(1745),Z(110)),(q*.572,Y(1930),Z(111))],.012,'pipe',S(8,5),2)
tube([(-.572,Y(1935),Z(111)),(.572,Y(1935),Z(111))],.012,'pipe',S(8,5),1,smooth=False)
for px in (640,850,1105,1425,1745,1900): tube([(x*.975,y,z-.022) for x,y,z in roof(Y(px),Z(float(np.interp(px,[p[0] for p in rp],[p[1] for p in rp])))-.012,Z(112),.55)],.010,'iron',S(8,4),1,smooth=False)
dump(sys.argv[1])
