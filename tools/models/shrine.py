"""夜の参道。Blender(bpy)で石畳・鳥居・灯籠・狛犬・山門・杉・彼岸花などの部品を作り、焼き込んで GLB にする。
   python shrine.py 出力先"""
import bpy, bmesh, sys, math, random, numpy as np, os
from mathutils import Vector, Matrix, noise
OUT=sys.argv[1]; R=random.Random(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def mat(name,rgb,rough=.85,metal=0,emit=None,strength=1.):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*rgb,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=strength
    return m
# 杉の枝の絵（透過つき）
def spray(n=512):
    from PIL import Image, ImageDraw
    k=2; im=Image.new('RGBA',(n*k,n*k),(26,38,26,0)); d=ImageDraw.Draw(im); r=random.Random(4)
    def twig(x,y,a,L,w,dep):
        px,py=x,y; m=int(L/7)
        for i in range(m):
            t=i/m; a+=r.gauss(0,.035); qx,qy=px+math.cos(a)*7,py+math.sin(a)*7; d.line((px,py,qx,qy),fill=(52,38,26,255),width=max(1,int(w*(1-t))))
            for sg in(-1,1):
                for _ in range(2 if dep else 1):
                    l=(15 if dep else 11)*(1-.55*t)*r.uniform(.7,1.25)*k*.75; an=a+sg*r.uniform(.45,.95); g=r.randint(0,34); d.line((px,py,px+math.cos(an)*l,py+math.sin(an)*l),fill=(30+g//2,58+g,30+g//3,255),width=3)
            if dep and i%(3 if dep==2 else 4)==1 and t<.93:
                for sg in(-1,1): twig(px,py,a+sg*r.uniform(.5,.85),L*(.50 if dep==2 else .42)*(1-t*.75)*r.uniform(.75,1.1),w*.55,dep-1)
            px,py=qx,qy
    twig(0,n*k/2,0,n*k*.96,9,2); return im.resize((n,n),Image.LANCZOS)
os.makedirs(OUT,exist_ok=True); spray().save(os.path.join(OUT,'cedar.webp'),quality=84)
M=dict(stone=mat('stone',(.5,.5,.5)),wood=mat('wood',(.5,.5,.5)),red=mat('red',(.5,.5,.5)),roof=mat('roof',(.5,.5,.5),.7),glow=mat('glow',(1,.5,.18),.5,0,(1,.42,.10),6.),leaf=mat('leaf',(.5,.5,.5)),rope=mat('rope',(.5,.5,.5)),paper=mat('paper',(.75,.72,.65)))
class P:
    """頂点色つきの部品をためて一つにする"""
    def __init__(s,name): s.name=name; s.o=[]
    def add(s,bm,m,col,col2=None,ns=2.,moss=0.,wear=.35,smooth=False,seed=0.):
        me=bpy.data.meshes.new(s.name); bm.normal_update(); 
        cl=bm.loops.layers.float_color.new('Color')
        c1=np.array(col); c2=np.array(col2 if col2 else [v*.55 for v in col])
        for f in bm.faces:
            f.smooth=smooth
            for l in f.loops:
                p=l.vert.co; n=noise.fractal(p*ns+Vector((seed,seed*2,0)),1.,2.,4)*.5+.5; c=c1*n+c2*(1-n)
                k=noise.noise(p*ns*7+Vector((9,seed,3)))*.5+.5; c=c*(1-wear*.6+wear*1.2*k)
                if moss>0:
                    up=max(0,f.normal.z)*.7+.3; q=noise.fractal(p*1.7+Vector((31,seed,5)),1.,2.,3)*.5+.5; g=min(1,max(0,(q-.42)*4))*moss*up; c=c*(1-g)+np.array([.035,.055,.018])*g
                l[cl]=(*np.clip(c,0,1),1)
        bm.to_mesh(me); bm.free(); me.materials.append(M[m]); o=bpy.data.objects.new(s.name,me); sc.collection.objects.link(o); s.o.append(o); return o
    def done(s):
        bpy.ops.object.select_all(action='DESELECT')
        for o in s.o: o.select_set(True)
        bpy.context.view_layer.objects.active=s.o[0]
        if len(s.o)>1: bpy.ops.object.join()
        o=bpy.context.view_layer.objects.active; o.name=s.name; o.data.name=s.name; print(s.name,len(o.data.polygons)); return o
def rough(bm,a,f,seed=0.):
    for v in bm.verts: v.co+=noise.noise_vector(v.co*f+Vector((seed,seed,seed)))*a
def box(sx,sy,sz,at=(0,0,0),bev=.02,cuts=0,rot=None,a=0.,f=2.,seed=0.,taper=1.,seg=2):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: k=taper if v.co.z>0 else 1; v.co=Vector((v.co.x*sx*k,v.co.y*sy*k,v.co.z*sz))
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=seg,affect='EDGES',profile=.6)
    if cuts: bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>.25],cuts=cuts,use_grid_fill=True)
    if a: rough(bm,a,f,seed)
    if rot: bmesh.ops.transform(bm,matrix=rot.to_4x4(),verts=bm.verts)
    bmesh.ops.translate(bm,vec=Vector(at),verts=bm.verts); return bm
def lathe(prof,n=20,at=(0,0,0),a=0.,f=3.,seed=0.,ang=0.):
    bm=bmesh.new(); rings=[]
    for r,z in prof: rings.append([bm.verts.new((math.cos(ang+i/n*math.tau)*r,math.sin(ang+i/n*math.tau)*r,z)) for i in range(n)])
    for A,B in zip(rings,rings[1:]):
        for i in range(n): bm.faces.new((A[i],A[(i+1)%n],B[(i+1)%n],B[i]))
    if prof[0][0]>1e-3: bm.faces.new(rings[0][::-1])
    if prof[-1][0]>1e-3: bm.faces.new(rings[-1])
    if a: rough(bm,a,f,seed)
    bmesh.ops.translate(bm,vec=Vector(at),verts=bm.verts); return bm
def tube(pts,rs,n=8):
    bm=bmesh.new(); rings=[]; pts=[Vector(p) for p in pts]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized(); s=d.orthogonal().normalized() if i==0 else (rings_s-d*rings_s.dot(d)).normalized(); rings_s=s; t=d.cross(s)
        rings.append([bm.verts.new(p+(s*math.cos(j/n*math.tau)+t*math.sin(j/n*math.tau))*rs[i]) for j in range(n)])
    for A,B in zip(rings,rings[1:]):
        for i in range(n): bm.faces.new((A[i],A[(i+1)%n],B[(i+1)%n],B[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); return bm
ST,ST2=(.20,.20,.205),(.085,.085,.095); RED,RED2=(.36,.045,.022),(.13,.018,.012); WD,WD2=(.10,.062,.038),(.035,.022,.016); BLK=(.022,.022,.028)
def shide(p,x,y,z,s=1.,ph=0.):
    for j in range(4):
        p.add(box(.085*s,.006,.10*s,(x+(.030 if j%2 else -.030)*s,y,z-(.05+j*.088)*s),0,rot=Matrix.Rotation(.35*(1 if j%2 else -1),3,'Y')),'paper',(.62,.60,.54),(.36,.33,.28))
def rope(p,a,b,sag,r,n=26):
    pts=[];a=Vector(a);b=Vector(b)
    for i in range(n+1): t=i/n; q=a.lerp(b,t); q.z-=sag*4*t*(1-t); pts.append(q)
    for ph in(0,2.09,4.19):
        pp=[]
        for i,q in enumerate(pts): an=i*1.05+ph; pp.append(q+Vector((0,math.cos(an),math.sin(an)))*r*.55)
        p.add(tube(pp,[r*(.55+.5*math.sin(math.pi*min(1,max(0,i/n)))) for i in range(n+1)],6),'rope',(.36,.29,.16),(.16,.12,.06),6.,smooth=True)
    return pts
# --- 鳥居 (高さ約5.6m, 幅6m)
p=P('torii')
for q in(-1,1):
    p.add(lathe([(.30,0),(.30,.10),(.26,.12),(.255,1.0),(.235,3.2),(.215,4.72)],20,(q*2.6,0,0),.012,1.2,q),'red',RED,RED2,1.4,smooth=True); p.add(lathe([(.42,-.1),(.42,.16),(.37,.24),(.33,.26)],20,(q*2.6,0,0),.02,2,q),'stone',ST,ST2,2,.6,smooth=True)
    p.add(lathe([(.268,.30),(.272,.85),(.262,.86)],20,(q*2.6,0,0)),'wood',BLK,None,2)
p.add(box(6.3,.24,.34,(0,0,3.85),.02,2,a=.012,f=1.),'red',RED,RED2,1.4); p.add(box(.34,.20,.62,(0,0,4.36),.015),'wood',WD,WD2)
def kasagi(w,d,h,z,cv):
    bm=box(w,d,h,(0,0,0),.02); bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>1],cuts=13,use_grid_fill=True)
    for v in bm.verts: v.co.z+=z+cv*(abs(v.co.x)/(w/2))**2.4
    return bm
p.add(kasagi(7.0,.34,.26,4.86,.26),'red',RED,RED2,1.4); p.add(kasagi(7.6,.52,.20,5.10,.32),'wood',BLK,(.05,.045,.045),2,.35)
pts=rope(p,(-2.4,.0,3.55),(2.4,.0,3.55),.38,.085)
for i in(5,10,16,21): shide(p,pts[i].x,.02,pts[i].z-.04,1.25)
p.done()
# --- 灯籠
def lantern(name,lit):
    p=P(name); s=.012
    p.add(lathe([(.42,-.05),(.42,.12),(.34,.18),(.30,.28),(.17,.34)],6,(0,0,0),s,3),'stone',ST,ST2,2.4,.8); p.add(lathe([(.15,.32),(.13,.75),(.16,.80),(.16,.86),(.13,.90),(.145,1.30)],14,(0,0,0),s,3),'stone',ST,ST2,2.4,.4,smooth=True)
    p.add(lathe([(.15,1.28),(.34,1.42),(.36,1.50),(.30,1.52)],6,(0,0,0),s,3),'stone',ST,ST2,2.4,.5)
    for i in range(6):
        a=i/6*math.tau; p.add(box(.055,.055,.36,(math.cos(a)*.235,math.sin(a)*.235,1.69),.008,rot=Matrix.Rotation(a,3,'Z')),'stone',ST,ST2,3,.3)
    if lit: p.add(lathe([(.185,1.53),(.20,1.70),(.185,1.86)],6,(0,0,0),ang=.52),'glow',(1,.5,.18))
    else: p.add(lathe([(.10,1.53),(.10,1.86)],6),'wood',(.01,.01,.012))
    p.add(lathe([(.24,1.86),(.52,1.90),(.545,1.98),(.36,2.10),(.17,2.24),(.09,2.28)],6,(0,0,0),s,3),'stone',ST,ST2,2.4,1.); p.add(lathe([(.07,2.26),(.115,2.33),(.10,2.42),(.035,2.52),(.0,2.56)],12),'stone',ST,ST2,2.4,.5,smooth=True); p.done()
lantern('lantern',True); lantern('lantern_dead',False)
# --- 石畳 (6m x 8m の一区画)
p=P('path'); y=-4.
while y<4:
    h=R.uniform(.5,.78); x=-3.
    while x<3-.05:
        w=min(R.uniform(.55,1.25),3-x); w=w if 3-x-w>.3 else 3-x; p.add(box(w-.028,h-.028,.22,(x+w/2,y+h/2,-.105+R.uniform(-.013,.013)),.018,1,rot=None,a=.008,f=3,seed=R.random()*9,seg=1),'stone',(.175,.175,.18),(.075,.077,.087),2.2,.55,seed=R.random()*20); x+=w
    y+=h
for q in(-1,1):
    for i in range(6): p.add(box(.28,1.30,.40,(q*3.17,-3.34+i*1.335,-.08),.03,1,a=.014,f=3,seed=i+q),'stone',ST,ST2,2.2,.8,seed=i)
p.done()
# --- 石垣と段
p=P('steps')
for j in range(7):
    x=-3.4
    while x<3.35:
        w=min(R.uniform(.9,1.7),3.4-x); p.add(box(w-.02,.50,.20,(x+w/2,j*.42,j*.19-.0),.02,1,a=.012,f=2.5,seed=R.random()*9),'stone',(.18,.18,.185),(.08,.08,.09),2,.6,seed=R.random()*9); x+=w
for q in(-1,1): p.add(box(.5,3.2,.34,(q*3.72,1.3,.78),.03,2,rot=Matrix.Rotation(.42,3,'X'),a=.01),'stone',ST,ST2,2,.7)
p.done()
# --- 玉垣
p=P('fence')
for i in range(7): p.add(box(.17,.17,1.15+R.uniform(-.05,.05),(-1.8+i*.6,0,.52),.02,rot=Matrix.Rotation(R.uniform(-.05,.05),3,'Y'),a=.006,f=4,taper=.92),'stone',ST,ST2,3,.8,seed=i)
for z in(.42,.86): p.add(box(4.2,.09,.11,(0,0,z),.01,2,a=.006),'stone',ST,ST2,3,.5)
p.done()
# --- 山門 (主が現れる)
p=P('gate')
for x in(-3.6,-1.75,1.75,3.6):
    for y in(-1.3,1.3): p.add(lathe([(.38,-.1),(.38,.18),(.30,.22)],16,(x,y,0),.01,2),'stone',ST,ST2,2,.5); p.add(lathe([(.25,.2),(.24,4.4)],16,(x,y,0),.01,1.5),'wood',WD,WD2,1.6,smooth=True)
for z,h in((4.2,.34),(4.72,.26)):
    for y in(-1.3,1.3): p.add(box(8.6,.26,h,(0,y,z),.02),'wood',WD,WD2,1.6)
for x in np.linspace(-4,4,17): p.add(box(.12,3.9,.15,(x,0,4.98),.01),'wood',WD,WD2,2)
for x in(-2.68,2.68):
    for i in range(7): p.add(box(.07,.07,3.2,(x-.75+i*.25,1.25,1.9),0),'wood',WD,WD2,2)
def roof(w,d,z,h,cv):
    bm=bmesh.new(); nx,ny=36,16; g={}
    for i in range(nx+1):
        for j in range(ny+1):
            u,v=i/nx*2-1,j/ny*2-1; e=abs(v); zz=z+h*(1-e)**1.55+cv*abs(u)**3*e**2; g[i,j]=bm.verts.new((u*w/2*(1-.10*(1-e)),v*d/2,zz+(.035 if i%2 else 0)))
    for i in range(nx):
        for j in range(ny): bm.faces.new((g[i,j],g[i+1,j],g[i+1,j+1],g[i,j+1]))
    r=bmesh.ops.extrude_face_region(bm,geom=bm.faces[:]); bmesh.ops.translate(bm,vec=(0,0,-.16),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); return bm
p.add(roof(11.4,6.4,5.0,2.5,.65),'roof',(.075,.08,.095),(.03,.032,.04),1.5,.5); p.add(box(9.6,.42,.5,(0,0,7.55),.04,3,a=.01),'roof',(.07,.075,.09),(.03,.03,.04),2,.3)
for q in(-1,1): p.add(box(.5,.5,.8,(q*4.85,0,7.75),.06,taper=.6),'roof',(.07,.075,.09),(.03,.03,.04))
pts=rope(p,(-1.7,-1.45,4.0),(1.7,-1.45,4.0),.42,.15)
for i in(6,13,20): shide(p,pts[i].x,-1.5,pts[i].z-.06,2.0)
for q in(-1,1):
    p.add(lathe([(.03,2.55),(.20,2.60),(.29,2.85),(.29,3.15),(.20,3.40),(.10,3.45)],16,(q*2.68,-1.62,0)),'glow',(1,.35,.15),smooth=True); p.add(lathe([(.16,3.42),(.16,3.50)],12,(q*2.68,-1.62,0)),'wood',BLK); p.add(lathe([(.012,3.5),(.012,4.2)],6,(q*2.68,-1.62,0)),'wood',BLK)
p.done()
# --- 杉
def cedar(name,seed):
    r=random.Random(seed); p=P(name); H=r.uniform(15,19); n=12
    pts=[(math.sin(i*.7+seed)*.10*i/n,math.cos(i*.9+seed)*.10*i/n,i/n*H) for i in range(n+1)]; bm=tube(pts,[.52*(1-i/n)**.85+.03+(.30 if i==0 else 0) for i in range(n+1)],14); bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if e.calc_length()>1],cuts=2)
    for v in bm.verts: a=math.atan2(v.co.y,v.co.x); v.co+=Vector((math.cos(a),math.sin(a),0))*(math.sin(a*9+v.co.z*.4)*.035)
    p.add(bm,'wood',(.090,.055,.038),(.030,.020,.016),1.4,.35,.7)
    bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); N=118
    def card(o,d,s,L,w,droop,up):
        prev=None
        for j in range(4):
            u=j/3; c=o+d*(L*u)+Vector((0,0,up*L*u-droop*L*u**2)); q=(bm.verts.new(c-s*w*(.75+.25*u)),bm.verts.new(c+s*w*(.75+.25*u)))
            if prev:
                f=bm.faces.new((prev[0],q[0],q[1],prev[1]))
                for l,(a,b) in zip(f.loops,((0,u-1/3),(0,u),(1,u),(1,u-1/3))): l[uv].uv=(b,a)
            prev=q
    for i in range(N):
        t=.27+.73*(i/N)**.92; z=t*H; L=((1-t)**.8*3.7+.55)*r.uniform(.8,1.15); a=i*2.399+r.uniform(-.3,.3); d=Vector((math.cos(a),math.sin(a),0)); s=Vector((-d.y,d.x,0)); o=Vector((0,0,z))+d*.08
        k=r.uniform(-.5,.5); s1=(s*math.cos(k)+Vector((0,0,1))*math.sin(k)); s2=(s*.35+Vector((0,0,.94))).normalized()
        card(o,d,s1,L,L*.42,.55,.18); card(o,d,s2,L*.95,L*.34,.55,.12)
    p.add(bm,'leaf',(.80,.90,.70),(.42,.52,.46),.9,0,.35,smooth=True); p.done()
cedar('cedar_a',1); cedar('cedar_b',5)
# --- 岩、墓石、彼岸花、草、落ち葉
for k in range(2):
    p=P('rock_'+'ab'[k]); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=4,radius=.6)
    for v in bm.verts: n=v.co.normalized(); v.co=n*(.55+.22*noise.fractal(n*1.7+Vector((k*7,0,0)),1.,2.,3)+.10*abs(noise.noise(n*4+Vector((k,2,1))))); v.co.z*=.72
    p.add(bm,'stone',ST,ST2,2.4,1.,smooth=False); p.done()
p=P('grave'); p.add(box(.95,.95,.24,(0,0,.08),.03,1,a=.012),'stone',ST,ST2,2,.8); p.add(box(.66,.66,.24,(0,0,.32),.03,1,a=.01),'stone',ST,ST2,2,.6); p.add(box(.40,.40,.95,(0,0,.90),.035,2,a=.012,f=3,taper=.94),'stone',ST,ST2,2,.55)
for i,x in enumerate((-.30,-.18,.24)): p.add(box(.07,.012,1.75,(x,.42,.95),0,rot=Matrix.Rotation(.05*(i-1),3,'Y')),'wood',(.20,.155,.10),(.09,.065,.04),3)
p.done()
p=P('higan'); r=random.Random(3)
for f in range(5):
    ox,oy=r.uniform(-.22,.22),r.uniform(-.22,.22); h=r.uniform(.36,.55); p.add(tube([(ox,oy,0),(ox+.01,oy,h*.5),(ox+.02,oy+.01,h)],[.007,.006,.006],5),'leaf',(.05,.11,.035),(.025,.05,.02))
    c=Vector((ox+.02,oy+.01,h)); bm=bmesh.new()
    for i in range(16):
        a=i/16*math.tau+r.random()*.2; d=Vector((math.cos(a),math.sin(a),0)); s=Vector((-d.y,d.x,0)); L=.12 if i%2 else .17; w=.012 if i%2 else .003; prev=None
        for j in range(7):
            t=j/6; an=t*(3.7 if i%2 else 2.1)-.2; q=c+d*(L*.55*(math.sin(an)+.15) if i%2 else L*t)+Vector((0,0,L*.42*(1-math.cos(an)) if i%2 else L*.7*math.sin(t*2.0))); ww=w*(1-t*.6); v=(bm.verts.new(q-s*ww),bm.verts.new(q+s*ww))
            if prev: bm.faces.new((prev[0],prev[1],v[1],v[0]))
            prev=v
    p.add(bm,'leaf',(.75,.035,.030),(.42,.012,.018),6,0,.3,smooth=True)
p.done()
p=P('grass'); bm=bmesh.new(); r=random.Random(9)
for i in range(34):
    a=r.random()*math.tau; rr=r.random()**.6*.42; b=Vector((math.cos(a)*rr,math.sin(a)*rr,0)); d=Vector((r.gauss(0,1),r.gauss(0,1),0)).normalized(); s=Vector((-d.y,d.x,0)); h=r.uniform(.18,.46); prev=None
    for j in range(4):
        t=j/3; q=b+d*(h*.55*t*t)+Vector((0,0,h*(t-.25*t*t))); w=.011*(1-t*.95); v=(bm.verts.new(q-s*w),bm.verts.new(q+s*w))
        if prev: bm.faces.new((prev[0],prev[1],v[1],v[0]))
        prev=v
p.add(bm,'leaf',(.075,.095,.035),(.028,.045,.020),2,0,.5,smooth=True); p.done()
# --- 立てかけた幟
p=P('nobori'); p.add(tube([(0,0,0),(0,0,4.3)],[.035,.028],8),'wood',WD,WD2); p.add(tube([(-.03,0,4.15),(.62,0,4.15)],[.018,.018],6),'wood',WD,WD2)
bm=bmesh.new(); g={}
for i in range(5):
    for j in range(25):
        x,z=i/4*.56,4.12-j/24*3.0; g[i,j]=bm.verts.new((x+.02,.05*math.sin(j*.5+i*.6)*(j/24),z+(R.uniform(-.16,.05) if j==24 else 0)))
for i in range(4):
    for j in range(24): bm.faces.new((g[i,j],g[i+1,j],g[i+1,j+1],g[i,j+1]))
p.add(bm,'paper',(.50,.055,.040),(.24,.025,.022),1.6,0,.6,smooth=True); p.done()
# --- 道中の部品: 朱の太鼓橋(長さ14m)、竹、地蔵、卒塔婆
p=P('bridge'); L=14.; AH=1.10; az=lambda y:AH*(1-(2*y/L)**2); n=46
for i in range(n):
    y=-L/2+(i+.5)*L/n; p.add(box(5.5,L/n-.022,.13,(R.uniform(-.03,.03),y,az(y)-.07),.012,1,rot=Matrix.Rotation(math.atan(-8*AH*y/L**2),3,'X'),a=.006,f=3,seed=i),'wood',(.115,.070,.045),(.045,.028,.020),2.2,.12,seed=i)
for q in(-1,1):
    ys=[-L/2+j*L/16 for j in range(17)]
    p.add(tube([(q*2.42,y,az(y)-.26) for y in ys],[.17]*17,8),'red',RED,RED2,1.4,smooth=True)
    for h,r in((.52,.045),(.86,.062)): p.add(tube([(q*2.68,y,az(y)+h) for y in ys],[r]*17,8),'red',RED,RED2,1.8,smooth=True)
    for j in range(9):
        y=-L/2+.12+j*(L-.24)/8; b=j in(0,4,8); z=az(y); p.add(lathe([(.10 if b else .062,-.55),(.10 if b else .062,1.02 if b else .86)],12,(q*2.68,y,z)),'red',RED,RED2,1.8,smooth=True)
        if b: p.add(lathe([(.125,1.0),(.13,1.05),(.085,1.09),(.082,1.13),(.13,1.20),(.125,1.29),(.05,1.39),(.0,1.46)],14,(q*2.68,y,z)),'roof',(.12,.10,.05),(.04,.045,.03),3,smooth=True)
    for y in(-4.2,0,4.2): p.add(lathe([(.17,-3.2),(.16,az(y)-.2)],12,(q*2.3,y,0)),'red',RED,RED2,1.4,smooth=True)
for y in(-4.2,0,4.2): p.add(box(5.4,.22,.26,(0,y,az(y)-.42),.02),'red',RED,RED2,1.4)
p.done()
def bamboo(name,seed,m):
    r=random.Random(seed); p=P(name); bm2=bmesh.new()
    for c in range(m):
        a=r.random()*math.tau; rr=(c/m)**.6*1.25; x,y=math.cos(a)*rr,math.sin(a)*rr; H=r.uniform(8.5,12.5); R0=r.uniform(.045,.07); ln=r.uniform(.4,1.5); la=r.random()*math.tau; pts=[];rs=[]; K=9
        for i in range(K+1):
            t=i/K; o=ln*t**2.6
            for e,f in((-.02,1.),(.0,1.16)) if 0<i<K else((0,1.),): pts.append((x+math.cos(la)*o,y+math.sin(la)*o,t*H+e)); rs.append(R0*(1-.8*t)*f)
        p.add(tube(pts,rs,6),'leaf',(.115,.170,.060),(.055,.095,.040),1.2,0,.35,smooth=True,seed=c)
        for i in range(46):
            t=.36+.64*(i/46)**.8; o=ln*t**2.6; b=Vector((x+math.cos(la)*o,y+math.sin(la)*o,t*H)); a=i*2.4+r.random(); d=Vector((math.cos(a),math.sin(a),r.uniform(-.1,.5))); B=b+d*r.uniform(.25,1.05)*(1.15-t*.6)
            for j in range(3):
                an=a+r.uniform(-.9,.9); e=Vector((math.cos(an),math.sin(an),r.uniform(-1.1,-.15))).normalized(); s=e.cross(Vector((0,0,1))).normalized()*r.uniform(.016,.026); l=r.uniform(.20,.36); v=[bm2.verts.new(q) for q in(B,B+e*l*.35-s,B+e*l,B+e*l*.35+s)]; bm2.faces.new(v)
    p.add(bm2,'leaf',(.130,.200,.065),(.050,.095,.040),1.,0,.4,smooth=True); p.done()
bamboo('bamboo_a',2,5); bamboo('bamboo_b',8,4)
p=P('jizo'); p.add(lathe([(.30,-.05),(.30,.10),(.24,.13)],12,(0,0,0),.012,4),'stone',ST,ST2,3,.8); p.add(lathe([(.19,.10),(.215,.22),(.19,.50),(.15,.66),(.075,.735)],16,(0,0,0),.008,5),'stone',ST,ST2,3,.7,smooth=True)
bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=3,radius=.125)
for v in bm.verts:
    v.co.z*=1.12; f=v.co.normalized()
    if f.y<-.5: v.co.y-=.012*max(0,1-abs(f.x)*5)*max(0,1-abs(f.z+.05)*4); v.co.y+=.012*max(0,1-abs(abs(f.x)-.35)*7)*max(0,1-abs(f.z-.08)*7)
bmesh.ops.translate(bm,vec=(0,0,.84),verts=bm.verts); p.add(bm,'stone',ST,ST2,4,.5,smooth=True)
for q in(-1,1): p.add(tube([(q*.16,-.06,.55),(q*.15,-.16,.42),(q*.02,-.20,.46)],[.05,.045,.032],8),'stone',ST,ST2,4,.4,smooth=True)
bm=bmesh.new(); g={}
for i in range(13):
    for j in range(5): a=-1.9+i/12*3.8; rr=.115+j*.030+.006*math.sin(i*2.1+j); g[i,j]=bm.verts.new((math.sin(a)*rr,-math.cos(a)*rr,.735-j*.052*(1.2 if abs(a)<1 else .8)))
for i in range(12):
    for j in range(4): bm.faces.new((g[i,j],g[i,j+1],g[i+1,j+1],g[i+1,j]))
p.add(bm,'paper',(.46,.045,.035),(.24,.022,.020),5,0,.4,smooth=True); p.done()
p=P('sotoba'); r=random.Random(5)
for i in range(6):
    x=-.75+i*.30+r.uniform(-.06,.06); H=r.uniform(1.5,2.3); w=.095; bm=bmesh.new(); pr=[(w/2,0),(w/2,H-.42),(w*.32,H-.40),(w/2,H-.34),(w/2,H-.27),(w*.32,H-.25),(w/2,H-.19),(w*.5,H-.12),(0,H)]; pr=pr+[(-a,b) for a,b in pr[-2::-1]]
    F=[bm.verts.new((a,-.008,b-.25)) for a,b in pr]; B=[bm.verts.new((a,.008,b-.25)) for a,b in pr]; bm.faces.new(F); bm.faces.new(B[::-1])
    for j in range(len(pr)): bm.faces.new((F[j],B[j],B[(j+1)%len(pr)],F[(j+1)%len(pr)]))
    bmesh.ops.transform(bm,matrix=(Matrix.Rotation(r.uniform(-.13,.13),3,'Y')@Matrix.Rotation(r.uniform(-.12,.05),3,'X')).to_4x4(),verts=bm.verts); bmesh.ops.translate(bm,vec=(x,r.uniform(-.12,.12),0),verts=bm.verts); p.add(bm,'wood',(.215,.170,.115),(.085,.065,.045),3.2,.1,.5,seed=i)
    for j in range(4): p.add(box(.05,.004,.10,(x,-.016,H-.72-j*.17),0),'wood',(.015,.014,.014))
p.done()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'shrine.glb'),export_format='GLB',use_selection=True,export_vertex_color='NAME',export_vertex_color_name='Color',export_all_vertex_colors=False,export_texcoords=True,export_yup=True,export_apply=True)
print('KB',os.path.getsize(os.path.join(OUT,'shrine.glb'))//1024)
