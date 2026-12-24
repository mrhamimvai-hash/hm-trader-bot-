import sys; from kit import *
kind=sys.argv[1]; reset(); EG=kind=='egret'; PK=kind=='parakeet'
def split(o,rule):
    """give faces to several colours: rule(centre,normal) -> name"""
    names={}; 
    for p in o.data.polygons: names.setdefault(rule(p.center,p.normal),set()).add(p.index)
    for m,keep in names.items():
        bm=bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.index not in keep],context='FACES'); n=bpy.data.objects.new(m,bpy.data.meshes.new(m)); bm.to_mesh(n.data); bm.free(); n.data.materials.clear(); n.data.materials.append(mat(m)); C.scene.collection.objects.link(n); n['g']=o['g']
    bpy.data.objects.remove(o)
def feather(l,w,m,grp,th=.004):
    o=poly([(0,-w*.18),(l*.25,-w*.42),(l*.7,-w*.5),(l*.93,-w*.3),(l,0),(l*.95,w*.3),(l*.7,w*.5),(l*.25,w*.42),(0,w*.18)],-th/2,th/2,m,'xy',grp=grp); return o
if EG:
    b=loft([ell(-.30,0,.0,.03,.03),ell(-.2,0,.0,.09,.09),ell(-.02,0,.0,.115,.12),ell(.14,0,.03,.08,.085),ell(.20,0,.05,.045,.05)],'back',2)
    tube([(0,.16,.05),(0,.27,.03),(0,.33,.11),(0,.27,.19),(0,.30,.235)],[.05,.036,.026,.024,.03],'back',14,8); h=loft([ell(.27,0,.235,.026,.028),ell(.31,0,.24,.034,.034),ell(.35,0,.238,.026,.024),ell(.375,0,.236,.012,.012)],'back',2); tube([(0,.365,.236),(0,.43,.232),(0,.52,.224)],[.012,.008,.002],'beak',8)
    for q in (-1,1): spin([(0,.006),(.006,.004),(.008,0)],'eye',12,x=q*.027,y=.325,z=.246) if q>0 else move(spin([(0,.006),(.006,.004),(.008,0)],'eye',12,x=.027,y=.325,z=.246),s=(-1,1,1))
    for q in (-1,1): tube([(q*.03,-.12,-.08),(q*.03,-.3,-.05),(q*.028,-.55,-.03)],.007,'leg',6,grp='legs'); [tube([(q*.028,-.55,-.03),(q*.028+a,-.62,-.035)],.004,'leg',6,grp='legs') for a in (-.02,0,.02)]
    span,cho=.62,.26
else:
    s=.86 if PK else 1; hw=.105*s
    b=loft([ell(-.32,0,.02,.02,.016),ell(-.24,0,.01,.06*s,.055),ell(-.08,0,-.005,hw,.115),ell(.08,0,.005,hw*.98,.115),ell(.19,0,.045,.075,.08),ell(.25,0,.075,.072,.072),ell(.32,0,.088,.07,.068),ell(.375,0,.082,.045,.043),ell(.395,0,.078,.02,.02)],'back',2)
    myna=kind=='myna'
    split(b,lambda c,n:('head' if c.y>(.17 if not PK else .5) else 'belly' if n.z<(-.25 if myna else -.05) and c.y<.19 else 'back') if not (kind=='doyel') else ('head' if c.y>.07 or n.z>-.05 else 'belly'))
    if PK: tube([(0,.38,.10),(0,.425,.09),(0,.43,.05)],[.032,.022,.004],'beak',10)
    else:
        for a in (1,-1): tube([(0,.375,.082+a*.006),(0,.42,.080+a*.004),(0,.47,.073)],[.017,.010,.002],'beak',8)
    for q in (-1,1):
        e=spin([(0,.010),(.009,.008),(.013,0)],'eye',14,x=.058 if not PK else .062,y=.325,z=.098,rz=.35); 
        if q<0: move(e,s=(-1,1,1))
        if myna: r=spin([(0,.004),(.018,.003),(.022,-.004)],'beak',14,x=.060,y=.318,z=.096,rz=.35); move(r,s=(q,1,1))
    for q in (-1,1): tube([(q*.04,-.03,-.10),(q*.045,.02,-.17),(q*.045,-.02,-.25)],[.012,.007,.006],'leg',6,grp='legs'); [tube([(q*.045,-.02,-.25),(q*.045+a,.04*(1 if f else -1)-.02,-.255)],.005,'leg',6,grp='legs') for a,f in ((-.02,1),(0,1),(.02,1),(0,0))]
    n=5; L=.62 if PK else .30 if kind=='doyel' else .22
    for i in range(-n,n+1): t=feather(L*(1-(.075 if PK else .018)*abs(i)),.045,'tailw' if abs(i)>3 and kind!='parakeet' else 'tail','body'); move(t,rz=-pi/2+i*.035); move(t,y=-.24,z=.015-abs(i)*.003,rx=.0)
    span,cho=(.50,.2) if PK else (.46,.24)
# wings: covert plate and flight feathers, hinge at the origin
N=10
for i in range(N): # primaries
    t=i/(N-1); f=feather(cho*(1.05+.62*t if t<.8 else 1.55-.35*(t-.8)*5),.05*(span/.46),'tip' ,'wing',.003); move(f,rz=-pi/2+t*1.28); move(f,x=span*(.52+.12*t),y=.02-.012*t,z=-.003*i*.3)
for i in range(9):
    t=i/8; f=feather(cho*(.92+.08*t),.062*(span/.46),'patch' if 5<=i and kind in('myna','doyel') else 'wing','wing',.003); move(f,rz=-pi/2-.10+t*.12); move(f,x=span*(.05+.46*t),y=.0)
for row,(k,m) in enumerate(((.55,'wing'),(.34,'back'))):
    for i in range(10): t=i/9; f=feather(cho*k,.075*(span/.46),m,'wing',.003); move(f,rz=-pi/2+t*t*.8); move(f,x=span*(.03+.60*t),y=.025-.02*t,z=.006+.005*row)
tube([(0,.02,0),(span*.32,.06,.004),(span*.62,.02,.004),(span*.82,-.05,.0)],[.032,.026,.018,.006],'back',10,8,grp='wing')
# folded wing for sitting
for i in range(7): f=feather((.36 if not PK else .42)-i*.018,.05,'tip' if i<3 else 'patch' if kind in('myna','doyel') and i==3 else 'wing','fold',.004); move(f,rz=-pi/2-.02,ry=0); move(f,ry=pi/2*.86); move(f,x=.098-.002*i,y=.12+.0*i,z=-.02+i*.017,rx=.08)
finish(f'out/{kind}.glb',40)
