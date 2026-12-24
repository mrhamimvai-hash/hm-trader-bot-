import sys; from kit import *
def cabin(st,win_side,ws,rw,inner=.045):
    """a cab with real openings: outer shell minus a smaller one, windows cut out, glass just inside"""
    o=loft(st,'paint',2,[(1,.0),(3,.55)]); return o
def boxy(kind):
    J=kind=='jeep'; F=1.42 if J else 1.62; B=-1.28 if J else -1.6; W=.86 if J else .89; R=.39 if J else .385; nose=2.0 if J else 2.3; tail=-2.02 if J else -2.68
    zb,belt=.5,1.13; cow=.86 if J else .98; hoodz=1.07 if J else 1.05
    def sec(w,top,hump=.0,b=zb): return [(0,b),(w*.86,b),(w*.965,b+.08),(w,b+.3),(w*.99,top-.09),(w*.955,top-.018),(w*.7,top+hump*.7),(0,top+hump)]
    st=[(nose,sec(W*.93,hoodz-.09,.0,zb+.06)),(nose-.06,sec(W*.975,hoodz-.03,.012)),(nose-.25,sec(W,hoodz,.02)),((nose+cow)/2,sec(W,hoodz+.035,.03)),(cow+.02,sec(W,belt,.02)),(cow-.12,sec(W,belt,.0)),(-.3,sec(W,belt)),(tail+.3,sec(W,belt)),(tail+.06,sec(W*.99,belt-.005)),(tail,sec(W*.965,belt-.03,0,zb+.04))]
    body=loft(st,'paint',2,[(2,.35),(5,.72)],ecrease=.55)
    # wheel arches
    ar=R+.085
    for y in (F,B):
        for q in (-1,1): cut(body,poly([(y-ar,.2)]+arc(y,R+.05,ar,pi,0,22)+[(y+ar,.2)],q*(W-.34),q*(W+.2),'cut'))
        for q in (-1,1):
            f=ribbon(arc(y,R+.05,ar+.012,pi*1.04,-pi*.04,30),.05,W-.05,W+.055,closed=False); f.data.materials.clear(); f.data.materials.append(mat('trim')); bev(f,.012,2,50); 
            if q<0: move(f,s=(-1,1,1))
            obj_in=spin([(ar-.004,W-.36),(ar-.004,W-.02)],'dark',40); move(obj_in,y=y,z=R+.05); bm=bmesh.new(); bm.from_mesh(obj_in.data); bmesh.ops.delete(bm,geom=[f_ for f_ in bm.faces if f_.calc_center_median().z<.42],context='FACES'); bm.to_mesh(obj_in.data); bm.free(); obj_in['g']='body'
            if q<0: move(obj_in,s=(-1,1,1))
            hs=spin([(0,W-.375),(ar-.05,W-.375),(ar-.0,W-.36),(ar+.012,W-.32),(ar+.012,W-.06)],'dark' if J or y>0 else 'paint',40); move(hs,y=y,z=R+.05); cut(hs,box(0,0,0,4,40,.84,'cut',0)); 
            if q<0: move(hs,s=(-1,1,1))
    # inside of the cab, bed
    back=tail+.12 if J else -.98
    cut(body,poly(rnd([(-W+.09,cow-.1),(W-.09,cow-.1),(W-.09,back),(-W+.09,back)],.05),.62,1.6,'cut','xy'))
    if not J: cut(body,poly(rnd([(-W+.075,-1.13),(W-.075,-1.13),(W-.075,tail+.055),(-W+.075,tail+.055)],.03),.72,1.6,'cut','xy'))
    # panel gaps
    d=.02
    doors=[(cow-.13,-.16),(-.185,-1.0 if not J else -1.0)]
    for i,(a,b) in enumerate(doors):
        low=.56; o=[(a,belt+.05),(a,low),(b,low),(b,belt+.05)]
        if i==1: o=[(a,belt+.05),(a,low),(B+ar+.12,low),(b,low+.34),(b,belt+.05)]
        for q in (-1,1): cut(body,ribbon(rnd(o,[.001,.05,.05,.001] if i==0 else [.001,.05,.08,.12,.001]),.007,q*(W-.035),q*(W+.06),closed=False))
    cut(body,ribbon([(-W*.9,nose-.02),(-W*.9,cow+.06),(W*.9,cow+.06),(W*.9,nose-.02)],.007,hoodz-.12,belt+.1,'xy',closed=False))
    for q in (-1,1): cut(body,ribbon([(cow+.07,belt+.1),(cow+.07,.56)],.006,q*(W-.03),q*(W+.06),closed=False))
    if not J:
        for q in (-1,1): cut(body,ribbon([(-1.055,belt+.1),(-1.055,.45)],.014,q*(W-.05),q*(W+.06),closed=False))
        cut(body,ribbon([(-W+.1,belt+.1),(-W+.1,.72),(W-.1,.72),(W-.1,belt+.1)],.007,tail-.05,tail+.03,'xz',closed=False)); 
        for i in range(9): box(-.72+i*.18,(tail-1.08)/2,.728,.09,-tail-1.25,.014,'paint',.006)
        for y in (-1.115,): box(0,y,belt+.004,W*2-.1,.05,.02,'trim',.008)
        for q in (-1,1): box(q*(W-.04),(tail-1.06)/2,belt+.004,.055,-tail-1.12,.022,'trim',.009)
        for q in (-1,1): tube([(q*(W-.1),-1.16,1.13),(q*(W-.1),-1.2,1.6),(q*(W-.2),-1.2,1.7),(0,-1.2,1.71),(-q*(W-.2)*.02,-1.2,1.71)],.028,'dark'); tube([(q*(W-.12),-1.2,1.5),(q*(W-.1),-1.85,1.14)],.022,'dark')
        box(0,-.99,.95,W*2-.2,.05,.5,'paint',.01)
    # nose: recess, grille, lamps
    cut(body,poly(rnd([(-.74,hoodz-.32),(.74,hoodz-.32),(.74,hoodz-.075),(-.74,hoodz-.075)],.035),nose-.07,nose+.1,'cut','xz'))
    gz=hoodz-.198
    box(0,nose-.066,gz,1.46,.012,.24,'dark',.004)
    if J:
        for i in range(8): box(-.35+i*.1,nose-.035,gz,.03,.05,.215,'paint',.01)
    else:
        for i in range(4): box(0,nose-.035,gz-.085+i*.057,.84,.05,.02,'chrome',.006)
        box(0,nose-.028,gz,.2,.05,.09,'trim',.02)
    for q in (-1,1):
        if J:
            spin([(.108,0),(.112,.045),(.098,.055),(.092,.02)],'chrome',36,'y',x=q*.585,y=nose-.06,z=gz+.005); spin([(0,.045),(.05,.04),(.093,.012),(.1,0)],'lamp',36,'y',x=q*.585,y=nose-.045,z=gz+.005)
            box(q*.585,nose-.05,gz-.0,.27,.02,.236,'paint',.01)
        else:
            o=rnd([(.45,gz-.1),(.735,gz-.07),(.735,gz+.105),(.45,gz+.09)],.02); L=poly(o,nose-.065,nose-.018,'lamp','xz',.006); 
            for r in (.07,): spin([(r,0),(r+.008,.04),(r-.006,.042),(r-.012,.005)],'chrome',28,'y',x=q*.55,y=nose-.045,z=gz); 
            if q<0: move(L,s=(-1,1,1))
        box(q*.8,nose-.13,gz,.05,.13,.12,'amber',.015)
    # bumpers
    bp=loft([(y,[(0,.36),(x*.98,.36),(x,.40),(x,.53),(x*.98,.57),(0,.57)]) for y,x in ((nose-.16,W+.0),(nose-.05,W+.01),(nose+.06,W-.03),(nose+.13,W-.16),(nose+.145,W-.3))],'trim' if J else 'paint2',1,[(1,.6),(4,.6)],ecrease=.5)
    cut(bp,poly(rnd([(-.4,.41),(.4,.41),(.4,.52),(-.4,.52)],.02),nose+.1,nose+.3,'cut','xz')); box(0,nose+.1,.465,.79,.02,.1,'dark',0)
    for i in range(3): box(0,nose+.118,.435+i*.03,.79,.02,.008,'trim',.002)
    for q in (-1,1): spin([(0,.02),(.045,.012),(.05,0),(.056,0),(.06,.018),(.052,.022)],'lamp',24,'y',x=q*.58,y=nose+.118,z=.465); box(q*.33,nose+.17,.36,.04,.1,.06,'metal',.01)
    box(0,tail-.05,.5,W*2-.1,.14,.15,'trim' if J else 'chrome',.03,3); box(0,nose+.153,.6,.44,.012,.1,'plate',.004); box(0,tail-.13,.6,.44,.012,.1,'plate',.004)
    box(0,.0,.5,1.0,-tail+nose-.5,.14,'dark',.02); box(0,nose-.35,.42,1.1,.5,.03,'metal',.01)
    # cab
    H=1.86 if J else 1.78; top=W*.86; cabb=tail+.05 if J else -1.04; a0=cow-.06; a1=cow-.6 if not J else cow-.42
    def cs(w,wt,z): return [(0,belt-.06),(w*.9,belt-.06),(w,belt-.03),(w*.995,belt+.03),(wt+.02,z-.13),(wt-.015,z-.05),(wt-.1,z-.008),(0,z+.012)]
    def shell(e,m):
        s=[(a0-e*1.4,[(max(0,x-e if x else 0),min(z,belt+.03)) if 1 else 0 for x,z in cs(W*.985,W*.97,belt+.14)])]
        sts=[(a0-e*1.5,W*.98,W*.965,belt+.135),(a0-.03-e*1.5,W*.98,W*.96,belt+.2),((a0+a1)/2-e*1.4,W*.98,(top+W*.96)/2,(belt+H)/2+.04),(a1+.05-e,W*.98,top+.01,H-.055-e),(a1-.06,W*.98,top,H-.005-e),(-.3,W*.98,top,H+.01-e),(cabb+.32,W*.98,top,H-e),(cabb+.1+e*.3,W*.98,top-.0,H-.02-e),(cabb+e+(0 if J else .02),W*.975,top-.02,H-.08-e)]
        S_=[]
        for y,w,wt,z in sts: S_.append((y,[(0 if x==0 else x-e,zz) for x,zz in cs(w,wt,z)]))
        return loft(S_,m,2,[(3,.3),(5,.25)],ecrease=.6)
    cab=shell(0,'paint'); inn=shell(.035,'cut'); cut(cab,inn)
    hole=lambda:box(0,(cow-.14+back)/2,belt-.05,W*2-.2,cow-.14-back,.2,'cut',0)
    cut(cab,hole())
    slope=(a0-a1)/(H-belt-.1)
    ye=lambda z:a0-(z-belt-.1)*slope
    lo,hi=belt+.055,H-.13
    wins=[[(ye(lo)-.17,lo),(ye(hi)-.12,hi),(-.12,hi),(-.12,lo)],[(-.21,lo),(-.21,hi),((-.93 if J else -.86),hi),((-.93 if J else -.93),lo)]]
    if J: wins.append([(-1.03,lo+.02),(-1.03,hi),(tail+.24,hi),(tail+.2,lo+.02)])
    for p in wins:
        r=rnd(p,.05)
        for q in (-1,1):
            cut(cab,poly(r,q*.5,q*1.2,'cut')); 
    wz=belt+.13; ww=[(-W*.83,wz),(W*.83,wz),(top*.86,H-.115),(-top*.86,H-.115)]; cut(cab,poly(rnd(ww,.06),a1-.16,a0+.3,'cut','xz'))
    rwz=[(-W*.72,belt+.12),(W*.72,belt+.12),(top*.78,H-.17),(-top*.78,H-.17)]; cut(cab,poly(rnd(rwz,.05),cabb-.2,cabb+.35,'cut','xz'))
    for (y,b) in ((-.165,0),(-.975 if J else -.98,0)):
        for q in (-1,1): cut(cab,ribbon([(y,belt-.1),(y,H-.09),],.007,q*(top-.08),q*1.1,closed=False))
    g=shell(.014,'glass'); g2=poly([(-3,belt+.03),(3,belt+.03),(3,H-.1),(-3,H-.1)],-1.5,1.5,'cut'); cut(g,g2,op='INTERSECT')
    bm=bmesh.new(); bm.from_mesh(g.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if abs(f.normal.z)>.93],context='FACES'); bm.to_mesh(g.data); bm.free()
    bev(cab,.005,2,40); bev(body,.0045,2,40)
    box(0,(cow-.1+back)/2,.632,W*2-.2,cow-.1-back,.03,'dark',0); lin=shell(.05,'lining'); cut(lin,hole()); cut(lin,box(0,0,belt-.45,4,9,1,'cut',0)); cut(lin,poly([(-W,H-.12),(W,H-.12),(W,belt),(-W,belt)],-3,3,'cut','xz')) 
    # rain gutter, roof rack, mirrors, handles, wipers
    for q in (-1,1):
        tube([(q*(top+.022),a1+.0,H-.115),(q*(top+.018),-.3,H-.085),(q*(top+.018),cabb+.2,H-.095)],.009,'trim',8,8)
        for y in (-.05,-.86): box(q*(W+.006),y,belt-.13,.02,.15,.05,'trim',.01); box(q*(W+.03),y,belt-.125,.018,.13,.022,'trim' if J else 'chrome',.008)
        tube([(q*(W-.01),cow-.24,belt+.03),(q*(W+.09),cow-.22,belt+.09),(q*(W+.12),cow-.22,belt+.13)],.013,'trim')
        box(q*(W+.13),cow-.22,belt+.2,.17,.07,.2,'trim',.03,3); box(q*(W+.13),cow-.257,belt+.2,.14,.006,.165,'mirror',.002)
        tube([(q*.1-.1,a0+.05,belt+.05),(q*.1-.25,a0-.03,belt+.19),(q*.1-.42,a0-.08,belt+.25)],.007,'rubber',8)
        ty=-.24; box(q*(W-.05),(F+B)/2,.42,.17,F-B-2*ar-.12,.05,'trim',.015); 
        for y in (-.35,.45): tube([(q*.5,y,.47),(q*(W-.05),y,.42)],.02,'dark')
        # rear lamps
        if J: box(q*(W-.07),tail-.012,.86,.11,.05,.26,'tail',.015); box(q*(W-.07),tail-.018,.76,.09,.05,.05,'amber',.01)
        else: box(q*(W-.075),tail-.004,.93,.12,.05,.3,'tail',.02); box(q*(W-.075),tail-.01,.86,.1,.05,.06,'lamp',.01)
        # seats
        for y,w in ((.08,.5),(-.72,.56)):
            c=loft([(y+.27,[(0,.74),(w*.4,.74),(w*.46,.79),(w*.42,.85),(0,.83)]),(y+.2,[(0,.70),(w*.44,.7),(w*.5,.8),(w*.45,.89),(0,.86)]),(y-.22,[(0,.70),(w*.44,.7),(w*.5,.8),(w*.45,.87),(0,.83)])],'seat',2); move(c,x=q*.4)
            b=loft([(-.0,[(0,-.06),(w*.42,-.06),(w*.48,0),(w*.42,.07),(0,.05)]),(.35,[(0,-.05),(w*.42,-.05),(w*.48,0),(w*.42,.07),(0,.04)]),(.56,[(0,-.04),(w*.3,-.04),(w*.36,0),(w*.3,.05),(0,.04)]),(.6,[(0,-.03),(w*.2,-.03),(w*.24,0),(w*.2,.04),(0,.03)])],'seat',2); move(b,x=q*.4,y=y-.24,z=.86,rx=pi/2+.2) ; hd=box(q*.4,y-.41,1.53,.26,.09,.16,'seat',.04,3); 
    box(0,cow-.23,1.06,W*2-.22,.3,.2,'trim',.05,3); box(-.4,cow-.3,1.18,.36,.16,.07,'trim',.03,3); box(0,.0,.7,.2,1.2,.16,'trim',.03)
    sw=spin([(.18+.014*math.cos(a),.014*math.sin(a)) for a in [i*pi/4 for i in range(9)]],'trim',32,'z',grp='steer'); box(0,0,0,.34,.04,.014,'trim',.006,grp='steer'); box(0,-.08,0,.04,.17,.014,'trim',.006,grp='steer'); cyl(0,0,0,.05,.04,'trim','z',grp='steer')
    tube([(-.4,cow-.3,1.08),(-.4,cow-.46,1.14)],.03,'trim'); tube([(0,.32,.75),(0,.28,.95)],.012,'chrome'); cyl(0,.28,.97,.026,.05,'trim','z')
    if J:
        # rack, spare wheel, snorkel
        for q in (-1,1): tube([(q*.66,.3,H+.12),(q*.66,-1.7,H+.12)],.014,'dark',smooth=False); tube([(q*.66,.3,H+.2),(q*.66,-1.7,H+.2)],.014,'dark',smooth=False)
        for y in (.3,-1.7): tube([(-.66,y,H+.2),(.66,y,H+.2)],.014,'dark',smooth=False); tube([(-.66,y,H+.12),(.66,y,H+.12)],.014,'dark',smooth=False)
        for i in range(9): box(0,.1-i*.21,H+.12,1.32,.05,.016,'dark',.005)
        for y in (.3,-.36,-1.03,-1.7):
            for q in (-1,1): tube([(q*.66,y,H+.2),(q*.66,y,H+.12),(q*.7,y,H-.05)],.012,'dark',smooth=False)
        for i in range(4): spin([(0,.03),(.05,.026),(.066,.005),(.07,0),(.076,.03),(.074,-.05),(.03,-.07),(0,-.07)],'lamp' ,24,'y',x=-.45+i*.3,y=.36,z=H+.2)
        w=wheel(R,.24,.2,'steel',.012,26,'body'); 
        for o in w: move(o,rz=-pi/2); move(o,x=.12,y=tail-.17,z=1.05)
        tube([(W+.03,1.0,1.08),(W+.035,.78,1.2),(W-.02,.55,1.55),(W-.09,.42,1.84),(W-.09,.42,1.98)],.035,'trim',14); box(W-.09,.45,2.02,.1,.13,.13,'trim',.03,3); box(W+.0,1.1,1.0,.05,.26,.12,'trim',.02)
        for q in (-1,1): cut_=None
    else:
        for q in (-1,1): pass
    # exhaust, axles, mud flaps
    tube([(.5,-.8,.42),(.55,tail+.6,.4),(.6,tail-.08,.38)],.028,'metal')
    for y in (F,B): cyl(0,y,R,.05,W*2-.4,'dark'); spin([(0,.14),(.1,.1),(.14,0),(.1,-.1),(0,-.14)],'dark',20,'y',y=y,z=R)
    for q in (-1,1): box(q*(W-.13),B-ar-.03,.43,.24,.012,.3,'rubber',.004); box(q*(W-.13),F-ar-.03,.43,.24,.012,.28,'rubber',.004)
    wheel(R,.25,.205 if J else .22,'steel' if J else 'six',.013 if J else .009,26 if J else 34)
    finish(f'out/{kind}.glb'); print('axles',F,B,W-.12,R)
if __name__=='__main__':
    reset(); boxy(sys.argv[1])
