"""一人称の手。右手・甲が +Z・指が +Y。python hand.py 出力先 [種類]"""
import sys, numpy as np, math
from sdf import Shape; from bake import *; from enemies import sty
N=['wrist']+[f+str(i) for f in('thumb','index','middle','ring','pinky') for i in range(3)]; P_=[-1]+sum([[0,3*k+1,3*k+2] for k in range(5)],[])
def chain(o,d,ls,c=0.):
    o=np.array(o,float); d=np.array(d,float); d/=np.linalg.norm(d); r=[o]
    for i,l in enumerate(ls): r.append(r[-1]+d*l); 
    return r
# 焼く時は指を少し開いておく。付け根どうしが癒着すると、片方を曲げた時に水かきのように伸びるため
C=dict(thumb=chain((-.022,.022,-.009),(-.60,.78,-.16),(.045,.034,.028)),index=chain((-.0300,.0900,0),(-.17,1,0),(.044,.027,.023)),middle=chain((-.0070,.0945,.002),(-.035,1,0),(.049,.031,.024)),ring=chain((.0160,.0895,0),(.11,1,0),(.045,.029,.023)),pinky=chain((.0370,.0790,-.004),(.25,1,0),(.035,.021,.021)))
R=dict(thumb=(.0132,.0116,.0104,.0084),index=(.0098,.0090,.0083,.0071),middle=(.0100,.0092,.0085,.0073),ring=(.0095,.0087,.0080,.0068),pinky=(.0084,.0077,.0071,.0060))
def base(fat=1.):
    S=Shape(); g0=0
    S.cone((.0,-.10,-.004),(.0,-.012,-.002),.0290*fat,.0235*fat,.012,0,0); S.ell((0,-.005,-.002),(.029*fat,.022,.0195*fat),k=.02,bone=0); S.ell((.002,.012,-.0055),(.0295*fat,.040,.0190*fat),k=.024,bone=0)
    S.ell((.003,.048,-.004),(.040*fat,.052,.0150*fat),k=.018,bone=0); S.ell((-.022,.030,-.013),(.017*fat,.032,.014*fat),(0,0,.32),k=.016,bone=0); S.ell((.026,.030,-.011),(.014*fat,.034,.0125*fat),(0,0,-.10),k=.016,bone=0); S.ell((.003,.074,-.0035),(.0385*fat,.022,.0128*fat),k=.014,bone=0)
    for f,k in zip(C,range(5)):
        c=C[f]; r=[v*fat for v in R[f]]
        if f!='thumb':
            S.cone((c[0][0]*.60,.026,.003),tuple(c[0]+np.array([0,-.004,.000])),.0070,.0092,.012,0,0); S.ell(tuple(c[0]+np.array([0,-.003,.0030])),(.0092,.0105,.0080),k=.010,bone=0)
        else: S.cone((-.014,.010,-.006),tuple(c[0]),.0135,.0145,.014,0,0)
        for i in range(3):
            b=3*k+1+i; S.cone(tuple(c[i]),tuple(c[i+1]-(c[i+1]-c[i])*(.22 if i==2 else 0)),r[i],r[i+1],.0012 if i==0 and f!='thumb' else .0035,0,b)
            m=c[i]*.5+c[i+1]*.5; S.ell(tuple(m+np.array([0,0,-r[i]*.22])),(r[i]*.90,np.linalg.norm(c[i+1]-c[i])*.42,r[i]*.84),k=.006,bone=b)   # 指の腹
            if i: S.ell(tuple(c[i]+np.array([0,0,r[i]*.16])),(r[i]*.98,.0075,r[i]*.92),k=.006,bone=b)                                # 節
        d=(c[3]-c[2]); L=np.linalg.norm(d); d/=L; a=math.atan2(-d[0],d[1])
        S.ell(tuple(c[2]+d*L*.68+np.array([0,0,r[3]*.72])),(r[3]*.80,.0078,r[3]*.36),(0,0,a),k=0,g=1,bone=3*k+3)      # 爪
    return S
def sleeve(S,r0,r1,y0,y1,g,trim=None,t=.004,flat=1.):
    S.cone((0,y0,-.004),(0,y1,-.003),r0,r1,.004,g,0); S.box((0,y1+.03+r1*.0,0),(.12,.03,.12),g=g,op=1,k=.002)
    S.cone((0,y1+.02,-.003),(0,y1-.004,-.003),r1-t,(r1-t)*.72,.002,g,0,op=1)
    if trim is not None:
        for y in trim:
            n=26
            for i in range(n):
                a,b=i/n*math.tau,(i+1)/n*math.tau; q=(y-y0)/(y1-y0); rr=(r0+(r1-r0)*q)+.0006
                S.cone((math.sin(a)*rr,y,math.cos(a)*rr-.0035),(math.sin(b)*rr,y,math.cos(b)*rr-.0035),.0021,.0021,.0008,9,0)
SK=dict(g1=[.55,.33,.27,.70,.46,.38,.28])
def style(**k):
    d=dict(g0=[.42,.235,.165,.56,.335,.245,.50,0,0,0,0,.0006,0],**SK); d.update(k); s=sty(**d); s[0][13]=1.; s[1][13]=5.5
    for g in(2,3,9): s[g][12]=s[g][12] if len(k.get(f'g{g}',[]))>12 else .12
    return s
def flame():
    S=base(1.06)
    S.p=[q for q in S.p if q[10]!=1]          # 手袋なので爪は出さない
    for q in S.p: q[10]=2
    for f in('index','middle','ring'): S.cone((C[f][0][0]*.5,.030,.0150),tuple(C[f][0]+np.array([0,-.012,.0125])),.0005,.0006,.002,2,0)
    sleeve(S,.050,.043,-.115,-.030,3,(-.038,-.047)); return S,style(g2=[.62,.61,.57,.78,.77,.73,.82,0,0,0,.0022,1],g3=[.012,.022,.055,.025,.040,.085,.85,0,0,0,.003,1],g9=[.50,.30,.07,.72,.46,.13,.30,1,0,0,0,0,.1],g6=[1,.22,.03,1,.22,.03]),1
def mage():
    S=base(.93); sleeve(S,.050,.060,-.120,-.030,2,(-.040,-.046))
    for i in range(18):
        a=i/18*math.tau; S.ell((math.sin(a)*.0255,-.012+.002*math.sin(a),math.cos(a)*.0215-.002),(.0035,)*3,k=0,g=6 if i%3==0 else 4,bone=0)
    return S,style(g1=[.62,.10,.26,.80,.18,.38,.2],g2=[.62,.57,.56,.80,.74,.72,.85,0,0,0,.004,1],g9=[.55,.07,.22,.72,.12,.32,.6],g4=[.62,.42,.14,.8,.58,.24,.25,1,0,0,0,0],g6=[1,.25,.62,1,.25,.62,.2,0,1]),2
def stand():
    S=base(1.20)
    for f in('index','middle','ring','pinky'):
        c=C[f]; k=['thumb','index','middle','ring','pinky'].index(f); S.cone(tuple(c[0]+np.array([0,-.004,.006])),tuple(c[0]*.25+c[1]*.75+np.array([0,0,.0055])),.0125,.0100,.002,4,3*k+1); S.ell(tuple(c[0]+np.array([0,.002,.0150])),(.0065,.0085,.0050),k=.002,g=4,bone=3*k+1)
    S.box((0,.052,.0165),(.034,.020,.0045),(0,0,0),.004,.004,4,0); S.ell((0,.052,.0205),(.0085,.0110,.0050),k=0,g=6,bone=0); sleeve(S,.047,.044,-.115,-.022,4,(-.028,-.060,-.090))
    return S,style(g0=[.16,.12,.40,.27,.22,.58,.38,0,0,0,0,.0035],g1=[.10,.55,.45,.2,.75,.62,.25],g4=[.55,.38,.11,.78,.56,.20,.28,1,0,0,0,.4],g9=[.05,.32,.27,.08,.45,.38,.4,.6],g6=[.12,1,.72,.12,1,.72,.2,0,1]),0
def sword():
    S=base(1.02)
    for q in S.p:                              # 指ぬき手袋: 手のひらと指の付け根だけ革にする
        if q[10]==0 and (q[11]==0 or q[11]%3==1):
            q[10]=8; n=(7,8) if q[0]==0 else (4,5,6)
            for i in n: q[i]+=.0013
    sleeve(S,.049,.043,-.115,-.034,2,(-.042,)); S.box((.001,.050,.0150),(.026,.017,.0030),(0,0,0),.003,.003,4,0)
    for q in(-1,1): S.box((q*.0,-.022,q*.0),(.0305,.0050,.0265),(0,0,0),.005,.001,8,0)
    return S,style(g8=[.012,.012,.014,.035,.034,.038,.45],g2=[.010,.010,.013,.025,.025,.031,.62,0,0,0,.003,1],g4=[.10,.11,.13,.22,.24,.28,.32,1,0,0,0,.3],g9=[.45,.50,.58,.62,.68,.76,.3,1,0,0,0,0,.1]),0
def shiki():
    S=base(.99); sleeve(S,.049,.045,-.115,-.032,2,(-.040,)); return S,style(g2=[.014,.018,.040,.030,.036,.070,.85,0,0,0,.004,1],g9=[.20,.16,.55,.34,.28,.80,.5]),3
KH=dict(flame=flame,mage=mage,stand=stand,sword=sword,shiki=shiki)
def make(n,out,quick=False):
    print(n); S,st,dec=KH[n](); m=build(S,st,.00115,9000,512 if quick else 1024,(),P_,soft=.0028,scale=.11,pad=.08,ss=1 if quick else 2,smooth=3,deco=dec)
    g=GLB(); H=[np.zeros(3)]+[C[f][i] for f in C for i in range(3)]; ids=g.rig(N,P_,H); mt=g.material(m,'hand_'+n); me=g.mesh(m,'hand',mt)
    g.j['scenes'][0]['nodes']=[g.node(name='hand_'+n,children=[ids[0],g.node(name='mesh',mesh=me,skin=0)])]; g.save(f'{out}/hand_{n}.glb')
if __name__=='__main__':
    for n in (sys.argv[2].split(',') if len(sys.argv)>2 else KH): make(n,sys.argv[1],len(sys.argv)>3)
