"""式神。玉犬・鵺・蝦蟇・摩虎羅。 python beasts.py 出力先 [名前] [q]"""
import sys, numpy as np, math
from sdf import Shape; from bake import *; from enemies import sty, lord as _l, anims as eanims
import body as _b; from body import *; from rigs import q, mul, sm, lerpk
tau=math.tau; A3=lambda *v:np.array(v,float)
class Rig:
    def __init__(s,d): s.N=list(d); s.P=[(-1 if v[0] is None else s.N.index(v[0])) for v in d.values()]; s.H=[A3(*v[1]) for v in d.values()]; s.I={n:i for i,n in enumerate(s.N)}
    def clip(s,T,fn,n=20):
        out=[];off=[]
        for i in range(n+1):
            R={}; o=fn(i/n,R); Q=np.tile([0,0,0,1.],(len(s.N),1))
            for k,v in R.items(): Q[s.I[k]]=q(*v)
            out.append(Q); off.append(s.H[0]+(A3(*o) if o is not None else 0))
        return np.linspace(0,T,n+1),np.array(out),np.array(off)
def dog():
    d=dict(hips=(None,(0,.72,-.34)),chest=('hips',(0,.76,.10)),neck=('chest',(0,.86,.34)),head=('neck',(0,1.05,.52)),jaw=('head',(0,1.01,.58)),t1=('hips',(0,.80,-.50)),t2=('t1',(0,.98,-.70)))
    for q_,L in((1,'L'),(-1,'R')): d['fu'+L]=('chest',(q_*.12,.68,.26));d['fl'+L]=('fu'+L,(q_*.125,.40,.20));d['fp'+L]=('fl'+L,(q_*.125,.09,.24));d['bu'+L]=('hips',(q_*.11,.66,-.38));d['bl'+L]=('bu'+L,(q_*.125,.40,-.30));d['bp'+L]=('bl'+L,(q_*.125,.22,-.50))
    r=Rig(d); I=r.I; J=lambda n:tuple(r.H[I[n]]); S=Shape()
    S.ell((0,.76,.12),(.165,.205,.26),k=.08,bone=I['chest']); S.ell((0,.76,-.16),(.115,.135,.24),k=.10,bone=I['hips']); S.ell((0,.73,-.38),(.135,.150,.16),k=.08,bone=I['hips']); S.cone((0,.82,.26),(0,1.02,.47),.125,.090,.07,0,I['neck'])
    S.ell((0,1.06,.54),(.085,.080,.105),k=.05,bone=I['head']); S.cone((0,1.045,.60),(0,1.015,.80),.056,.036,.03,0,I['head']); S.ell((0,1.030,.832),(.022,.018,.016),k=.004,g=5,bone=I['head']); S.cone((0,.995,.58),(0,.965,.75),.036,.024,.012,0,I['jaw']); S.ell((0,.990,.71),(.030,.010,.10),k=.004,g=7,bone=I['jaw'])
    for q_,L in((1,'L'),(-1,'R')):
        S.cone((q_*.050,1.11,.50),(q_*.082,1.27,.455),.034,.006,.02,0,I['head']); S.ell((q_*.048,1.075,.625),(.013,.010,.013),k=0,g=6,bone=I['head']); S.cone((q_*.02,1.10,.625),(q_*.07,1.105,.585),.014,.010,.012,0,I['head'])
        for z,l in((.78,.045),(.70,.018),(.74,.018)): S.cone((q_*.024,1.004,z),(q_*.024,1.004-l,z+.004),.0075,.001,0,1,I['head']); S.cone((q_*.018,.976,z-.035),(q_*.020,.976+l*.7,z-.030),.006,.001,0,1,I['jaw'])
        S.cone(J('fu'+L),J('fl'+L),.080,.048,.05,0,I['fu'+L]); S.cone(J('fl'+L),J('fp'+L),.046,.030,.03,0,I['fl'+L]); S.cone(J('bu'+L),J('bl'+L),.105,.055,.06,0,I['bu'+L]); S.cone(J('bl'+L),J('bp'+L),.050,.030,.03,0,I['bl'+L]); a=J('bp'+L); S.cone(a,(a[0],.07,-.42),.030,.026,.02,0,I['bp'+L])
        for n,z in(('fp',.24),('bp',-.40)):
            S.ell((q_*.125,.045,z+.03),(.046,.036,.065),k=.02,bone=I[n+L])
            for i in(-1,0,1): S.cone((q_*.125+i*.026,.035,z+.08),(q_*.125+i*.028,.014,z+.115),.010,.002,.004,1,I[n+L])
    pr=None
    for i in range(9): t=i/8; p=(0,.80+.34*math.sin(t*1.5),-.48-.42*t+.12*t*t); pr and S.cone(pr,p,.045+.07*math.sin((t-.06)*2.6),.045+.07*math.sin(t*2.6)*(i<8),.04,0,I['t1' if t<.45 else 't2']); pr=p
    rn=np.random.default_rng(3)
    for i in range(60):   # 墨のように逆立つ毛
        z=rn.uniform(-.45,.46); a=rn.uniform(-1.5,1.5); y=.80+max(0,z)*.45; R=.16 if z>-.05 else .125; b=(math.sin(a)*R*.9,y+math.cos(a)*R*.75,z); l=rn.uniform(.07,.15); S.cone(b,(b[0]*1.25,b[1]+l*.45,z-l),.030,.002,.03,0,I['neck' if z>.32 else 'chest' if z>-.05 else 'hips'])
    # 額の紋
    S.ell((0,1.125,.585),(.012,.020,.008),(-.5,0,0),k=0,g=6,bone=I['head'])
    def gallop(c,R):
        s=lambda p,a=1.:a*math.sin((c+p)*tau); R['hips']=(s(.0,.16),0,0); R['chest']=(s(.5,.26),0,0); R['neck']=(.25+s(.05,.18),0,0); R['head']=(-.22+s(.55,.12),0,0); R['jaw']=(.25,0,0); R['t1']=(.35+s(.3,.3),s(.1,.2),0); R['t2']=(s(.5,.4),0,0)
        for L,p in(('L',0.),('R',.09)):
            R['fu'+L]=(s(.25+p,.85)-.05,0,0); R['fl'+L]=(max(0,s(.52+p,1.5)),0,0); R['fp'+L]=(s(.4+p,.5),0,0); R['bu'+L]=(s(.74+p,.80),0,0); R['bl'+L]=(-max(0,s(.02+p,.9)),0,0); R['bp'+L]=(max(0,s(.02+p,1.1)),0,0)
        return (0,.05+s(.12,.075),0)
    def bite(c,R):
        u=float(lerpk([(0,0),(.3,-.6),(.5,1),(.75,.6),(1,0)],c)); R['chest']=(-.25*u,0,0); R['neck']=(.35*u,.25*u,0); R['head']=(-.35*u,-.3*u,.3*u); R['jaw']=(.75*max(0,1-abs(c-.42)*5),0,0); R['fuL']=R['fuR']=(-.9*u,0,0); R['flL']=R['flR']=(.5*u,0,0); R['buL']=R['buR']=(.5*u,0,0); return (0,.18*max(0,u),.15*u)
    return r,S,sty(g0=[.010,.010,.016,.040,.036,.055,.62,0,0,0,0,.010,0],g1=[.6,.56,.45,.75,.7,.6,.35],g5=[.01]*3+[.03]*3+[.25],g6=[.55,.35,1,.55,.35,1],g7=[.25,.03,.05,.40,.06,.08,.3]),dict(run=r.clip(.46,gallop),bite=r.clip(.6,bite)),9000,.0070
def bird():
    d=dict(body=(None,(0,0,0)),neck=('body',(0,.04,.26)),head=('neck',(0,.12,.42)),jaw=('head',(0,.09,.48)),tail=('body',(0,.0,-.30)))
    for q_,L in((1,'L'),(-1,'R')): d['w1'+L]=('body',(q_*.12,.07,.10)); d['w2'+L]=('w1'+L,(q_*.52,.10,.16)); d['w3'+L]=('w2'+L,(q_*1.02,.08,.08)); d['leg'+L]=('body',(q_*.07,-.10,-.14))
    r=Rig(d); I=r.I; S=Shape(); H=lambda n:tuple(r.H[I[n]])
    S.ell((0,0,0),(.145,.135,.31),k=.05,bone=0); S.cone((0,.02,.22),(0,.12,.42),.105,.080,.06,0,I['neck']); S.ell((0,.135,.45),(.075,.072,.090),k=.04,bone=I['head']); S.cone((0,.135,.52),(0,.115,.66),.034,.010,.012,8,I['head']); S.cone((0,.115,.655),(0,.085,.675),.010,.002,.004,8,I['head']); S.cone((0,.095,.50),(0,.085,.61),.022,.006,.01,8,I['jaw'])
    S.ell((0,.140,.505),(.060,.058,.050),k=.01,g=1,bone=I['head'])      # 白い面
    for q_,L in((1,'L'),(-1,'R')):
        S.ell((q_*.034,.155,.545),(.017,.008,.016),(0,0,q_*.3),k=0,g=6,bone=I['head']); S.cone((q_*.045,.18,.43),(q_*.095,.30,.34),.022,.003,.02,0,I['head'])
        S.cone(H('w1'+L),H('w2'+L),.060,.036,.04,0,I['w1'+L]); S.cone(H('w2'+L),H('w3'+L),.036,.022,.03,0,I['w2'+L]); S.cone(H('w3'+L),(q_*1.34,.07,-.04),.022,.008,.02,0,I['w3'+L])
        for i in range(26):      # 風切羽
            t=i/25; x=.14+t*1.20; z0=.10+.07*math.sin(t*2.2)-.14*max(0,t-.75)*4*.5; l=.40+.16*math.sin(t*3.1)+.20*t*t; fan=.95*max(0,t-.55)**1.1*2.1; e=(q_*(x+math.sin(fan)*l),.03-.03*t,z0-math.cos(fan)*l); bn=I[('w1' if x<.52 else 'w2' if x<1.02 else 'w3')+L]; m=((q_*x+e[0])/2,.055,(z0+e[2])/2); yaw=math.atan2(e[0]-q_*x,e[2]-z0)
            S.ell(m,(.034,.0065,l*.52),(0,yaw,q_*.16),k=.0015,g=2 if i%2 else 3,bone=bn)
            if i%2==0: S.ell((q_*x,.075,z0-.07),(.040,.010,.13),(0,yaw*.6,0),k=.01,g=2,bone=bn)
        S.cone(H('leg'+L),(q_*.08,-.24,-.20),.030,.014,.02,8,I['leg'+L])
        for a in(-.5,0,.5): S.cone((q_*.08,-.24,-.20),(q_*.08+math.sin(a)*.08,-.29,-.17+math.cos(a)*.06),.012,.003,.006,1,I['leg'+L])
    for i in range(7): a=(i-3)*.13; S.ell((math.sin(a)*-.32,-.01,-.30-math.cos(a)*.24),(.038,.007,.28),(0,a,0),k=.0015,g=2 if i%2 else 3,bone=I['tail'])
    def fly(c,R):
        s=lambda p,a=1.:a*math.sin((c+p)*tau); 
        for L,q_ in(('L',1),('R',-1)): R['w1'+L]=(.10*s(.25),0,q_*(.12+s(0,.62))); R['w2'+L]=(0,q_*.12*s(.25),q_*(s(-.13,.42)-.10)); R['w3'+L]=(0,0,q_*(s(-.24,.50)-.05)); R['leg'+L]=(.7,0,0)
        R['neck']=(s(.5,.08),0,0); R['tail']=(s(.3,.14),0,0); return (0,-s(-.05,.07),0)
    return r,S,sty(g0=[.045,.028,.020,.10,.062,.040,.7,0,0,0,0,.008,.1],g1=[.60,.56,.48,.78,.73,.65,.45,0,0,0,0,0,.2],g2=[.075,.045,.030,.17,.105,.062,.72,0,0,0,.002,1,.05],g3=[.020,.014,.016,.050,.034,.034,.72,0,0,0,.002,1,.05],g6=[.9,.95,.35,.9,.95,.35],g8=[.30,.18,.04,.50,.32,.09,.4]),dict(fly=r.clip(.62,fly)),9000,.0062
def toad():
    d=dict(body=(None,(0,.34,-.10)),head=('body',(0,.46,.16)),jaw=('head',(0,.36,.14)),sac=('jaw',(0,.24,.30)))
    for q_,L in((1,'L'),(-1,'R')): d['f'+L]=('body',(q_*.27,.32,.18)); d['g'+L]=('f'+L,(q_*.40,.14,.20)); d['b'+L]=('body',(q_*.25,.26,-.30)); d['c'+L]=('b'+L,(q_*.46,.30,-.10)); d['e'+L]=('c'+L,(q_*.42,.06,-.34))
    r=Rig(d); I=r.I; S=Shape(); H=lambda n:tuple(r.H[I[n]]); rn=np.random.default_rng(5)
    S.ell((0,.36,-.12),(.31,.27,.36),k=.10,bone=0); S.ell((0,.50,.20),(.29,.150,.24),k=.10,bone=I['head']); S.ell((0,.37,.20),(.27,.075,.23),k=.02,g=3,bone=I['jaw']); S.ell((0,.27,.22),(.20,.14,.17),k=.06,g=3,bone=I['sac']); S.ell((0,.28,-.02),(.27,.20,.26),k=.06,g=3,bone=0)
    for q_,L in((1,'L'),(-1,'R')):
        S.ell((q_*.165,.635,.24),(.080,.075,.080),k=.04,bone=I['head']); S.ell((q_*.180,.650,.268),(.058,.055,.058),k=0,g=6,bone=I['head']); S.box((q_*.205,.652,.322),(.030,.009,.010),(0,q_*.55,0),.004,0,5,I['head'])
        S.cone(H('f'+L),H('g'+L),.085,.058,.05,0,I['f'+L]); S.cone(H('g'+L),(q_*.42,.04,.30),.055,.040,.04,0,I['g'+L]); S.cone(H('b'+L),H('c'+L),.135,.100,.07,0,I['b'+L]); S.cone(H('c'+L),H('e'+L),.090,.050,.05,0,I['c'+L]); S.cone(H('e'+L),(q_*.50,.03,-.02),.045,.032,.03,0,I['e'+L])
        for a in(-.7,-.2,.35): S.cone((q_*.42,.035,.30),(q_*.42+math.sin(a)*.13,.022,.30+math.cos(a)*.13),.024,.018,.02,0,I['g'+L]); S.cone((q_*.50,.03,-.02),(q_*.50+math.sin(a)*.17,.020,-.02+math.cos(a)*.17),.022,.018,.02,0,I['e'+L])
    for i in range(70):
        a=rn.uniform(-1.3,1.3); z=rn.uniform(-.42,.26); k=math.sqrt(max(0,1-((z+.10)/.42)**2)); p=(math.sin(a)*.30*k,.37+math.cos(a)*.26*k+(.02 if z>.05 else 0),z); rr=rn.uniform(.014,.036); S.ell(p,(rr,)*3,k=.02,bone=I['head'] if z>.06 else 0)
        if i%7==0: S.ell((p[0]*1.05,p[1]+rr*.6,z),(rr*.6,)*3,k=0,g=6,bone=I['head'] if z>.06 else 0)
    for i in range(12): t=i/11-.5; S.ell((t*.60,.44-.55*t*t,-.02-.02),(.036,.028,.030),(0,0,i),k=.004,g=8,bone=0)   # 注連縄
    def idle(c,R): s=math.sin(c*tau); R['sac']=(0,0,0); R['jaw']=(.03+.03*s,0,0); R['head']=(-.05+.03*s,0,0); return (0,.012*s,0)
    def lash(c,R): u=float(lerpk([(0,0),(.22,-.5),(.38,1),(.72,1),(1,0)],c)); R['body']=(-.10*u,0,0); R['head']=(-.45*max(0,u),0,0); R['jaw']=(.55*max(0,u),0,0); R['fL']=R['fR']=(.12*u,0,0); return (0,.05*u,.10*u)
    def hop(c,R):
        u=math.sin(c*math.pi); R['body']=(-.30*math.cos(c*math.pi)*u,0,0)
        for L,q_ in(('L',1),('R',-1)): R['b'+L]=(1.0*u,0,q_*-.3*u); R['c'+L]=(-1.0*u,0,0); R['e'+L]=(1.0*u,0,0); R['f'+L]=(-.7*u,0,0)
        return (0,.45*u,0)
    return r,S,sty(g0=[.055,.060,.030,.15,.135,.060,.42,0,0,0,0,.010,.25],g3=[.28,.22,.13,.42,.34,.21,.45,0,0,0,.002,1,.1],g5=[.004]*3+[.01]*3+[.2],g6=[1,.62,.10,1,.62,.10,.2,0,.8],g8=[.32,.27,.16,.50,.43,.28,.9]),dict(idle=r.clip(2.,idle),attack=r.clip(.9,lash),hop=r.clip(.7,hop)),9000,.0072
def giant():
    b=_b.Body(1.0,1.12,1.52,wide=1.32,arm=1.18,armr=1.32,head=.84,legr=1.08); S,h=b.s,b.h; b.headskull(.9,brow=1.7,nose=False,ears=False,eye=.012,mouth=1.3); b.pants(1.12,.86,flare=.55); b.obi(1.03,1.12,9); o=b.J['head']; C=B['chest']
    for q_ in(1,-1):    # 両目を覆う角
        p=[A3(*v)+o for v in((q_*.026,.095,.06),(q_*.085,.15,.06),(q_*.17,.20,-.02),(q_*.24,.30,-.12))]
        for i in range(3): S.cone(tuple(p[i]),tuple(p[i+1]),.030-.008*i,.022-.008*i,.01,1,B['head'])
        L='L' if q_>0 else 'R'; e,w=b.J['fore'+L],b.J['hand'+L]; S.cone(tuple(e*.8+w*.2),tuple(e*.05+w*.95),.076,.062,0,8,B['fore'+L])
        for t in(.3,.55,.8): c=e+(w-e)*t; dd=(w-e)/np.linalg.norm(w-e)*.006; S.cone(tuple(c-dd),tuple(c+dd),.082,.080,0,4,B['fore'+L])
    pr=None
    for i in range(12): t=i/11; p=(0,o[1]+.14-.62*t+.05,-.10-.10*math.sin(t*2.6)); pr and S.cone(pr,p,.030-.018*t,.030-.018*(t+.09),.02,5,B['head' if t<.3 else 'chest']); pr=p
    d=A3(.06,-.30,.95); d/=np.linalg.norm(d); f=b.J['fingR']; c=f+A3(0,-.01,.02); rx=math.atan2(-d[1],math.hypot(d[0],d[2])); ry=math.atan2(d[0],d[2]); S.cone(tuple(c-d*.14),tuple(c+d*.08),.017,.017,0,8,B['handR']); S.box(tuple(c+d*.46),(.030,.007,.38),(rx,ry,0),.005,0,4,B['handR']); S.box(tuple(c+d*.46),(.008,.009,.34),(rx,ry,0),.001,0,6,B['handR'])
    # 頭上の八つの輪
    y=o[1]+.42; z=-.02
    for i in range(32): a,b2=i/32*tau,(i+1)/32*tau; S.cone((math.sin(a)*.25,y+.03*0,z+math.cos(a)*.25),(math.sin(b2)*.25,y,z+math.cos(b2)*.25),.017,.017,.002,4,B['head'])
    for i in range(8): a=i/8*tau; S.cone((0,y,z),(math.sin(a)*.32,y,z+math.cos(a)*.32),.011,.011,.004,4,B['head']); S.ell((math.sin(a)*.335,y,z+math.cos(a)*.335),(.030,.030,.030),k=0,g=6 if i%2 else 4,bone=B['head'])
    S.ell((0,y,z),(.050,.026,.050),k=0,g=4,bone=B['head'])
    return b,S,sty(g0=[.34,.34,.36,.56,.55,.55,.55,0,0,0,0,.005,.12],g1=[.46,.42,.34,.66,.60,.50,.45],g3=[.02,.02,.026,.05,.048,.06,.9,0,0,.10,.010,1,.1],g4=[.45,.30,.09,.72,.50,.18,.3,1,0,0,0,0,0],g5=[.42,.42,.44,.62,.62,.64,.45],g6=[.55,.40,1,.55,.40,1],g8=[.03,.02,.018,.07,.05,.04,.6],g9=[.16,.12,.50,.28,.22,.72,.7,0,0,0,.004,1,0])
def make(n,out,quick=False):
    print(n); g=GLB(); tex=512 if quick else 1024
    if n=='giant':
        b,S,M=giant(); m=build(S,M,.0072,13000,tex,(),PAR,soft=.02,ss=1 if quick else 2); names,par,heads=BONES,PAR,[b.J[k] for k in BONES]; A,sp=eanims('lord',b); A={k:A[k] for k in('walk','idle','attack','roar')}
    else:
        r,S,M,A,tris,h=dict(dog=dog,bird=bird,toad=toad)[n](); m=build(S,M,h,tris,tex,(),r.P,soft=.03,ss=1 if quick else 2); names,par,heads,sp=r.N,r.P,r.H,{}
    ids=g.rig(names,par,heads); mt=g.material(m,n); me=g.mesh(m,n,mt); g.j['scenes'][0]['nodes']=[g.node(name='shiki_'+n,children=[ids[0],g.node(name='body',mesh=me,skin=0)],extras={k:round(v,4) for k,v in sp.items()})]
    for k,(t,Q,o) in A.items(): g.anim(k,t,ids,Q,o)
    g.save(f'{out}/shiki_{n}.glb')
if __name__=='__main__':
    for n in(sys.argv[2].split(',') if len(sys.argv)>2 else('dog','bird','toad','giant')): make(n,sys.argv[1],len(sys.argv)>3)
