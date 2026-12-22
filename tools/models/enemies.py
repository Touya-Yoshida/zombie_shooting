"""屍たちの造形と動き。 python enemies.py 出力先 [名前]"""
import sys, numpy as np, math
from body import *; from bake import *; from rigs import *
def sty(**k):
    """材質表。既定 + 上書き。色は linear"""
    #      lo rgb          hi rgb           粗さ 金属 発光 破れ しわ 凹凸 汚れ
    d={0:[.115,.135,.105, .29,.30,.225, .62,0,0,0,0,.0045,.55],1:[.36,.31,.22,.60,.54,.41,.5,0,0,0,0,0,.5],2:[.06,.065,.075,.13,.135,.15,.9,0,0,.40,.007,1,.6],
       3:[.045,.04,.042,.10,.09,.085,.92,0,0,.30,.007,1,.7],4:[.07,.07,.08,.16,.155,.16,.42,.85,0,0,0,1,.4],5:[.012,.011,.012,.035,.03,.03,.55,0,0,0,0,0,.2],
       6:[1,.35,.08,1,.35,.08,.4,0,1,0,0,0,0],7:[.16,.012,.012,.34,.035,.03,.3,0,0,0,0,0,0],8:[.10,.06,.03,.22,.14,.075,.8,0,0,0,0,0,.4],9:[.16,.02,.018,.30,.04,.035,.85,0,0,.25,.004,1,.5]}
    for a,b in k.items(): d[int(a[1:])]=[x if y is None else y for x,y in zip(d[int(a[1:])],list(b)+[None]*(13-len(b)))]
    r=[list(d[i])+[0.] for i in range(10)]; r[1][13]=1.; return r

def walker():
    b=Body(1.0,.93,.92); b.headskull(.45,brow=1.1); b.pants(1.12,.72); b.top(1.10,.72,wide=.12); b.s.box((0,.80,0),(.3,.115,.3),g=2,op=1,k=.004); b.obi(1.03); b.ribs(1); b.hair(.03,.99,seed=3)
    # 片腕の折れた骨
    a=b.J['foreL']*.45+b.J['handL']*.55; b.s.cone(tuple(a),tuple(a+np.array([.085,.045,.03])),.010,.004,.004,1,B['foreL'])
    return b,sty(g2=[.17,.17,.155,.34,.33,.29],g3=[.03,.032,.05,.07,.075,.10],g6=[1,.42,.07,1,.42,.07]),[(1,0,1.60,.10,.13),(.95,.10,1.22,.10,.20),(.8,-.45,1.0,.05,.16),(.5,-.1,1.05,.1,.16)],8200
def shroud():
    """白装束の女。長い髪が顔を隠す"""
    b=Body(.97,.84,.8,wide=.90); b.headskull(.6,gaunt=1.2,eye=.014); b.top(1.08,.55,wide=.2,hem=.90); S,h=b.s,b.h
    S.cone((0,1.0*h,0),(0,.55*h,-.01),.150*h*.84,.165*h,.05,2,B['hips'])
    for q,L in((1,'L'),(-1,'R')):
        kn,an=b.J['shin'+L],b.J['foot'+L]; S.cone(tuple(b.J['thigh'+L]),tuple(kn),.115*h,.120*h,.07,2,B['thigh'+L]); S.cone(tuple(kn),tuple(an+np.array([q*.02,-.10,0])),.120*h,.150*h,.10,2,B['shin'+L])
        e,w=b.J['fore'+L],b.J['hand'+L]; m=e*.35+w*.65; a=math.atan2(w[1]-e[1],w[0]-e[0]); S.cone(tuple(b.J['arm'+L]*.3+e*.7),tuple(e),.058,.058,.03,2,B['arm'+L])
        S.box((m[0]-q*.075,m[1]-.105,m[2]),(.115,.150,.022),(0,0,a+(0 if q>0 else math.pi)),.018,.05,2,B['fore'+L])
    S.box((0,-.20,0),(.8,.355,.8),g=2,op=1,k=.004)
    b.obi(1.07,.92,9); b.hair(.34,1.05,seed=8)
    o=b.J['head']
    for x in(-.05,-.028,-.006,.05): S.cone(tuple(o+np.array([x,.17,.075])),tuple(o+np.array([x*1.3,-.05-abs(x),.115])),.015,.006,.012,5,B['head'])
    return b,sty(g0=[.24,.25,.25,.40,.40,.37],g2=[.40,.39,.35,.62,.60,.54,.92,0,0,.33,.009],g9=[.10,.012,.02,.17,.02,.03],g6=[.55,.8,1,.45,.75,1]),[(1,0,1.55,.10,.12),(.7,.05,.95,.13,.22),(.8,.4,1.0,.05,.14)],8200
def runner():
    b=Body(1.02,.80,.72,arm=1.16,head=1.02); b.headskull(1.,brow=1.3,gaunt=1.35,mouth=1.4); b.pants(1.08,.35); b.ribs(1,1.29); b.ribs(-1,1.27); b.obi(1.0,.95,8)
    for i in range(9):
        y=1.02+i*.052; b.s.cone((0,y,-.085-.02*math.sin(i*.4)),(0,y+.012,-.125-.018*math.sin(i*.4)),.014,.005,.012,1,B['spine' if y<1.2 else 'chest'])
    return b,sty(g0=[.20,.10,.085,.36,.21,.165,.5,0,0,0,0,.006,.4],g3=[.03,.025,.02,.075,.06,.05,.9,0,0,.45],g6=[1,.12,.05,1,.12,.05]),[(1,0,1.60,.11,.17),(1,0,1.3,.10,.24),(1,.5,1.0,.05,.2),(1,-.5,1.0,.05,.2)],7800
def armored():
    """落武者。胴と肩の鎧が正面の攻撃を弾く"""
    b=Body(1.06,1.03,1.12,wide=1.06); b.headskull(.3,brow=1.4); b.pants(1.25,.9,flare=.4); b.top(1.10,.95,wide=.4,collar=False); b.hair(.20,1.02,front=False,seed=5); S,h=b.s,b.h; J=b.J
    for i in range(6):
        y=(1.44-i*.062)*h; S.ell((0,y,.0),((.212-.006*abs(i-1))*h*b.wide,.043*h,(.170-.004*i)*h),k=.004,g=4,bone=B['chest' if i<4 else 'spine'])
    for i in range(7):
        a=i/7*math.tau; x,z=math.sin(a),math.cos(a)
        for j in range(4): S.box((x*(.185+j*.016)*h,(1.03-j*.062)*h,z*(.150+j*.018)*h),(.075*h,.036*h,.010*h),(0,a,0),.006,0,4,B['hips'])
        S.cone((x*.19*h,1.07*h,z*.155*h),(x*.245*h,.82*h,z*.215*h),.006*h,.006*h,.0,9,B['hips'])
    for q,L in((1,'L'),(-1,'R')):
        a=J['arm'+L]
        for j in range(4): S.box(tuple(a+np.array([q*(.055+j*.022),.035-j*.056,0])*h),(.012*h,.040*h,.098*h),(0,0,q*.42),.008,0,4,B['arm'+L])
        S.cone(tuple(a+np.array([q*.09,.06,.05])*h),tuple(a+np.array([q*.15,-.15,.05])*h),.007*h,.007*h,0,9,B['arm'+L])
        kn,an=J['shin'+L],J['foot'+L]; S.cone(tuple(kn*.92+an*.08+np.array([0,0,.03])*h),tuple(an*.9+kn*.1+np.array([0,0,.022])*h),.050*h,.042*h,.0,4,B['shin'+L])
        e,w=J['fore'+L],J['hand'+L]; S.cone(tuple(e*.8+w*.2),tuple(e*.1+w*.9),.052*h,.042*h,0,4,B['fore'+L])
    # 兜の鉢と角、折れた矢
    o=J['head']; H=B['head']; S.ell(tuple(o+np.array([0,.135,-.012])*h),(.099*h,.088*h,.115*h),k=0,g=4,bone=H); S.ell(tuple(o+np.array([0,.05,.075])*h),(.095*h,.080*h,.10*h),k=.004,g=4,bone=H,op=1)
    for j in range(3): S.ell(tuple(o+np.array([0,.085-j*.036,-.050-j*.014])*h),((.118+j*.016)*h,.022*h,(.108+j*.012)*h),(.25,0,0),k=0,g=4,bone=H)
    S.ell(tuple(o+np.array([0,.0,.115])*h),(.080*h,.13*h,.10*h),k=.004,g=4,bone=H,op=1)
    for q in(1,-1):
        p=[np.array([q*x,y,z])*h+o for x,y,z in((.022,.165,.098),(.075,.225,.115),(.095,.310,.095),(.080,.375,.07))]
        for i in range(3): S.cone(tuple(p[i]),tuple(p[i+1]),(.014-.003*i)*h,(.011-.003*i)*h,.006,9 if q<0 and i==2 else 4,H)
    for a,d in(((.09,1.36,.13),(.05,.10,.20)),((-.11,1.22,.12),(-.10,.04,.18)),((.10,1.40,-.12),(.06,.12,-.2))):
        a=np.array(a)*h; d=np.array(d)*h; S.cone(tuple(a),tuple(a+d),.0055*h,.0055*h,0,8,B['chest']); S.box(tuple(a+d*.92),(.016*h,.003*h,.03*h),(math.atan2(-d[1],d[2]),math.atan2(d[0],abs(d[2])),0),.001,0,1,B['chest'])
    return b,sty(g4=[.055,.05,.055,.13,.115,.11,.38,.9],g9=[.20,.012,.012,.34,.03,.025,.85,0,0,.0,0],g2=[.03,.03,.04,.07,.07,.085],g6=[1,.25,.05,1,.25,.05]),[(1,0,1.6,.11,.11),(.6,0,1.05,.15,.2)],10500
def spitter():
    """喉と腹に呪いを溜めて吐く"""
    b=Body(1.0,1.0,.9,belly=1.35,wide=1.10,head=.98); b.headskull(1.5,mouth=1.5,ears=False,brow=.7); b.pants(1.12,.45); S,h=b.s,b.h
    r=np.random.default_rng(4)
    S.ell((0,1.51,.085),(.075,.075,.075),k=.05,bone=B['neck'])
    for i in range(26):
        a=r.uniform(-1.4,1.4); y=r.uniform(1.02,1.42); R=.135+.10*max(0,1-abs(y-1.13)/.22); p=(math.sin(a)*R*1.18,y,math.cos(a)*R+.03); rr=r.uniform(.013,.034)
        S.ell(p,(rr,)*3,k=.02,bone=B['spine' if y<1.22 else 'chest']); 
        if i%2==0: q=np.array(p)+np.array([math.sin(a),0,math.cos(a)])*rr*.55; S.ell(tuple(q),(rr*.62,)*3,k=0,g=6,bone=B['spine' if y<1.22 else 'chest'])
    for i in range(3): S.ell((.028-.028*i,1.50+.01*(i%2),.150),(.017,.022,.012),k=0,g=6,bone=B['neck'])
    return b,sty(g0=[.13,.15,.085,.33,.32,.17,.38,0,0,0,0,.006,.4],g6=[.35,1,.12,.35,1,.12,.35,0,.9],g3=[.05,.04,.03,.10,.08,.06]),[(1,0,1.55,.12,.12),(.5,.1,1.0,.2,.16)],8600
def lord():
    """山門の主。肩に折れた鳥居を背負う。胸の核が弱点"""
    b=Body(1.0,1.28,1.42,wide=1.42,arm=1.34,armr=1.45,head=.86,legr=1.12); b.headskull(1.2,brow=1.9,mouth=1.5,ears=False,eye=.016); b.pants(1.12,.62); S,h=b.s,b.h; J=b.J; C=B['chest']
    o=J['head']
    for q in(1,-1):
        p=[np.array(v)+o for v in((q*.05,.17,.03),(q*.13,.23,.04),(q*.19,.33,.02),(q*.17,.44,-.03))]
        for i in range(3): S.cone(tuple(p[i]),tuple(p[i+1]),.030-.008*i,.022-.008*i,.012,1,B['head'])
        for i in range(5):
            a=J['armL' if q>0 else 'armR']+np.array([q*(-.03+i*.022),.06+.015*(i%2),-.06+i*.030]); S.cone(tuple(a),tuple(a+np.array([q*.05,.13-.012*i,-.05+.02*i])),.024,.004,.02,1,B['arm'+('L' if q>0 else 'R')])
    # 胸の核
    S.ell((0,1.29,.175),(.085,.110,.075),k=.03,op=1,bone=C); S.ell((0,1.29,.10),(.09,.12,.06),k=.02,g=7,bone=C); S.ell((0,1.29,.130),(.046,.058,.040),k=0,g=6,bone=C)
    for i in range(4):
        for q in(1,-1): S.cone((q*.105,1.375-i*.052,.150),(q*.022,1.360-i*.052,.196),.013,.006,.012,1,C)
    # 背の鳥居(折れた柱と笠木)と綱
    for q in(1,-1): S.cone((q*.20,1.05,-.22),(q*.25,1.86+(.0 if q>0 else -.22),-.27),.040,.036,0,9,C)
    S.box((.03,1.70,-.265),(.36,.028,.026),(0,0,.05),.005,0,9,C); S.box((.02,1.87,-.27),(.47,.036,.044),(0,0,.07),.006,0,9,C); S.box((.02,1.915,-.27),(.50,.018,.055),(0,0,.07),.004,0,4,C)
    prev=None
    for i in range(17):
        t=i/16; p=(.32-.64*t,1.50-.30*math.sin(math.pi*t),.05+.155*math.sin(math.pi*t))
        if prev: S.cone(prev,p,.024,.024,.004,8,C)
        prev=p
        if i in(4,8,12): 
            for j in range(3): S.box((p[0]+(.012 if j%2 else -.012),p[1]-.045-j*.042,p[2]+.018),(.020,.024,.003),(0,0,.5 if j%2 else -.5),.001,0,1,C)
    return b,sty(g0=[.055,.05,.065,.16,.14,.155,.55,0,0,0,0,.008,.35],g9=[.22,.022,.012,.42,.06,.03,.7,0,0,0,0,0,.8],g8=[.30,.25,.15,.48,.41,.26,.9],g6=[1,.20,.04,1,.20,.04,.3,0,1],g3=[.03,.025,.03,.07,.055,.06]),[(1,0,1.55,.12,.13),(.8,.4,.8,.1,.25),(.8,-.4,.8,.1,.25)],15000

# ---------- 動き ----------
def arms_reach(P,J,t,amp=.03,y=1.32,z=.46,x=.13,ph=0.):
    for L,q in(('L',1),('R',-1)): P.arm(L,(q*x+math.sin(t+q)*amp,y+math.sin(t*2+q*1.3+ph)*amp+q*.05,z+math.cos(t+q*.8)*amp),(q*.6,-.8,0))
def anims(kind,b):
    J,h=b.J,b.h; A={}; sp={}
    tau=math.tau
    if kind in('walker','shroud','armored','spitter'):
        hun={'walker':.20,'shroud':.10,'armored':.14,'spitter':-.06}[kind]
        def up(P,c):
            s=math.sin(c*tau); P.r('spine',hun*.5,-s*.10,-s*.04).r('chest',hun*.7,-s*.14,s*.03).r('neck',-hun*.2+.05,s*.10,.10).r('head',-hun*.7,s*.12,.20+math.sin(c*tau+1)*.07).r('jaw',.16+.10*math.sin(c*tau*2))
            if kind=='walker': P.arm('L',(.17,1.30+.03*s,.44+.04*s),(.6,-.8,0)).arm('R',(-.23,.86+.02*s,.12-.12*s),(-.4,0,-1)).r('handL',.5).r('handR',.2)
            elif kind=='shroud': 
                for L,q_ in(('L',1),('R',-1)): P.arm(L,(q_*.14,1.24+.03*math.sin(c*tau+q_),.36),(q_,-.5,-.2)).r('hand'+L,1.1)
            elif kind=='armored': P.arm('L',(.34,.92,.05+.16*s),(.6,0,-1)).arm('R',(-.36,.94,.05-.16*s),(-.6,0,-1))
            else: P.arm('L',(.42,.95,.16+.08*s),(1,0,-.6)).arm('R',(-.42,.95,.16-.08*s),(-1,0,-.6))
        T,duty,step={'walker':(1.35,.64,.52),'shroud':(1.7,.70,.40),'armored':(1.25,.62,.62),'spitter':(1.45,.66,.42)}[kind]
        A['walk']=locomotion(J,h,T,duty,step,.07 if kind!='shroud' else .03,up,drag=.6 if kind=='walker' else 0,sway=.035 if kind!='armored' else .02); sp['walk']=step*h/(duty*T)
    if kind=='runner':
        def up(P,c):
            s=math.sin(c*tau); P.r('spine',.34,-s*.15).r('chest',.34,-s*.20,s*.05).r('neck',-.25,s*.1).r('head',-.52,s*.16,.06*s).r('jaw',.25+.1*math.sin(c*tau*2))
            P.arm('L',(.22,1.02-.10*s,.50-.24*s),(1,-.2,-.6)).arm('R',(-.22,1.02+.10*s,.50+.24*s),(-1,-.2,-.6))
        T,duty,step=.62,.36,.86; A['walk']=locomotion(J,h,T,duty,step,.20,up,n=20,drop=.11,sway=.02); sp['walk']=step*h/(duty*T)
    if kind=='lord':
        def up(P,c):
            s=math.sin(c*tau); P.r('spine',.20,-s*.12,-s*.05).r('chest',.22,-s*.16,s*.04).r('head',-.34,s*.18).r('jaw',.12)
            P.arm('L',(.50,.60+.05*s,.22+.20*s),(1,0,-.8)).arm('R',(-.50,.60-.05*s,.22-.20*s),(-1,0,-.8))
        T,duty,step=1.9,.66,.60; A['walk']=locomotion(J,h,T,duty,step,.09,up,n=30,drop=.07,sway=.05); sp['walk']=step*h/(duty*T)
    F={L:J['foot'+L] for L in'LR'}
    def stand(P,sp_=.05,drop=.035,z=.06):
        P.off+=np.array([0,-drop*h,0])
        P.leg('L',F['L']+np.array([sp_,0,z])*h); P.leg('R',F['R']+np.array([-sp_,0,-z])*h)
    def idle(P,t):
        s=math.sin(t/2.4*tau); P.off=np.array([.012*s,0,0]); stand(P); P.r('spine',.08+.02*s).r('chest',.10+.03*s).r('head',-.1,.1*s,.15).r('jaw',.12+.05*s)
        if kind=='lord': P.arm('L',(.52,.62+.02*s,.20),(1,0,-.8)).arm('R',(-.52,.62+.02*s,.20),(-1,0,-.8))
        else: P.arm('L',(.24,.92,.12+.02*s),(.5,0,-1)).arm('R',(-.24,.92,.12-.02*s),(-.5,0,-1))
    A['idle']=clip(J,2.4,idle)
    # 攻撃: 溜め → 一気に → 戻す。当たりは sp['hit'] 秒
    if kind=='spitter':
        def atk(P,t):
            u=lerpk([(0,0),(.55,1),(.72,1),(.86,-1),(1.1,-.7),(1.6,0)],t); P.off=np.array([0,0,-.05*u]); stand(P,.08); P.r('spine',-.22*u).r('chest',-.28*u).r('neck',-.15*u).r('head',-.30*u-.05).r('jaw',.15+.65*sm(.68,.84,t)*(1-sm(1.0,1.5,t)))
            P.arm('L',(.40+.05*u,1.05+.1*u,.10+.10*(1-u)),(1,0,-.6)).arm('R',(-.40-.05*u,1.05+.1*u,.10+.10*(1-u)),(-1,0,-.6))
        A['attack']=clip(J,1.6,atk); sp['hit']=.82
    elif kind=='lord':
        def slam(P,t):
            u=lerpk([(0,0),(.95,1),(1.15,1.05),(1.38,-1),(1.9,-.95),(2.7,0)],t); P.off=np.array([0,-.14*max(0,-u),.10*max(0,-u)]); stand(P,.10,.05,.10); P.r('spine',-.25*u if u>0 else -.55*u).r('chest',-.30*u if u>0 else -.55*u).r('head',-.15+.2*u).r('jaw',.1+.5*sm(.9,1.3,t)*(1-sm(1.8,2.4,t)))
            hy=lerpk([(0,.62),(.95,1.98),(1.15,2.02),(1.38,.28),(1.9,.30),(2.7,.62)],t); hz=lerpk([(0,.2),(.95,.02),(1.15,-.05),(1.38,.86),(1.9,.84),(2.7,.2)],t); hx=lerpk([(0,.5),(.95,.22),(1.38,.24),(1.9,.24),(2.7,.5)],t)
            P.arm('L',(hx,hy,hz),(1,-.1,-.3)).arm('R',(-hx,hy,hz),(-1,-.1,-.3))
        A['attack']=clip(J,2.7,slam); sp['hit']=1.38
        def throw(P,t):
            u=lerpk([(0,0),(.8,1),(1.0,1),(1.2,-1),(1.5,-.8),(2.0,0)],t); stand(P,.10,.05,.10); P.r('spine',.05-.05*u,.35*u).r('chest',.10-.10*u,.50*u).r('head',-.15,-.6*u).r('jaw',.25)
            P.arm('L',(.50,.80,.30),(1,0,-.8)); P.arm('R',tuple(lerpk([(0,(-.5,.62,.2)),(.8,(-.62,1.72,-.35)),(1.0,(-.62,1.75,-.40)),(1.2,(-.05,1.30,.80)),(1.5,(.10,.95,.65)),(2.0,(-.5,.62,.2))],t)),(-1,-.3,-.3))
        A['throw']=clip(J,2.0,throw); sp['throwhit']=1.18
        def roar(P,t):
            u=sm(0,.6,t)*(1-sm(2.0,2.6,t)); k=math.sin(t*38)*.02*u; stand(P,.14,.06,.10); P.r('spine',-.12*u+k).r('chest',-.30*u).r('neck',-.1*u).r('head',-.35*u+k).r('jaw',.1+.55*u); P.arm('L',(.50+.28*u,.62+.55*u,.20-.1*u),(1,0,-.8)).arm('R',(-.50-.28*u,.62+.55*u,.20-.1*u),(-1,0,-.8))
        A['roar']=clip(J,2.6,roar)
        def stun(P,t):
            u=sm(0,.35,t)*(1-sm(3.2,4.0,t)); P.off=np.array([0,-.30*u,0]); stand(P,.10,.05,.22); P.r('spine',.45*u+.03*math.sin(t*3)).r('chest',.10).r('head',.25*u,.15*math.sin(t*2)).r('jaw',.3); P.arm('L',(.42,.62-.35*u,.30+.25*u),(1,0,-.8)).arm('R',(-.42,.62-.35*u,.30+.25*u),(-1,0,-.8))
        A['stun']=clip(J,4.0,stun)
    else:
        big=1.25 if kind in('armored','runner') else 1.
        def atk(P,t):
            t*=1.0; u=lerpk([(0,0),(.38,1),(.48,1.05),(.62,-1),(.80,-.8),(1.15,0)],t); P.off=np.array([0,0,.10*max(0,-u)]); stand(P,.05,.05,.12); P.r('spine',.12-.16*u,.18*u*big).r('chest',.16-.20*u,.30*u*big).r('head',-.2+.1*u,-.3*u,.1).r('jaw',.15+.4*sm(.3,.6,t)*(1-sm(.7,1.1,t)))
            R=[(0,(-.2,1.1,.35)),(.38,(-.42,1.72,.02)),(.48,(-.42,1.74,-.02)),(.62,(.08,1.18,.62)),(.80,(.20,.92,.45)),(1.15,(-.2,1.1,.35))]
            P.arm('R',tuple(lerpk(R,t)),(-1,-.3,-.2)); P.arm('L',tuple(lerpk([(0,(.2,1.1,.35)),(.45,(.36,1.35,.12)),(.68,(.10,1.28,.60)),(1.15,(.2,1.1,.35))],t)),(1,-.4,-.2)); P.r('handR',-.4*u)
        A['attack']=clip(J,1.15,atk); sp['hit']=.60
    def hit(P,t):
        u=lerpk([(0,0),(.07,1),(.42,0)],t); P.off=np.array([0,0,-.07*u]); stand(P); P.r('spine',-.30*u,.25*u).r('chest',-.32*u,.30*u).r('head',.45*u,-.3*u).r('jaw',.3*u); P.arm('L',(.30+.18*u,1.0+.25*u,.20-.15*u),(1,0,-.6)).arm('R',(-.30-.10*u,1.0+.15*u,.20-.2*u),(-1,0,-.6))
    A['hit']=clip(J,.42,hit)
    # 倒れる: 膝が抜けて前へ / のけぞって後ろへ
    def dieF(P,t):
        k=sm(0,.42,t); f=sm(.34,.86,t)**1.6; bn=math.sin(min(1,max(0,(t-.86)/.22))*math.pi)*.02; P.off=np.array([0,-.46*k*h-.36*f*h+bn,.02+.30*f])
        P.r('hips',1.42*f+.10*k*(1-f)).r('spine',.25*k*(1-f)).r('chest',.20*k*(1-f)+.05).r('head',.30*k*(1-f)-.35*f,.5*f)
        fz=(1-f)
        for L,s in(('L',1),('R',-1)): P.leg(L,F[L]+np.array([s*.04,.02+.0*f,-.30*k-.42*f+.0*fz]),.2+1.15*max(k*.8,f),(s*.25,-1.*f,1-f*.9))
        P.arm('L',tuple(np.array([.30,.90,.25])*(1-f)+np.array([.42,.06,1.02])*f),(1,.2,-.3)).arm('R',tuple(np.array([-.30,.90,.20])*(1-f)+np.array([-.34,.06,.55])*f),(-1,.2,-.3))
    def dieB(P,t):
        k=sm(0,.30,t); f=sm(.16,.74,t)**1.5; bn=math.sin(min(1,max(0,(t-.74)/.25))*math.pi)*.03; P.off=np.array([0,-.10*k*h-.74*f*h+bn,-.20*k-.52*f]); P.r('hips',-1.46*f-.05*k).r('spine',-.30*k*(1-f)).r('chest',-.30*k*(1-f)).r('head',-.4*k*(1-f)+.15*f,.4*f)
        for L,s in(('L',1),('R',-1)): P.leg(L,F[L]+np.array([s*.09*f,.03*f+.10*math.sin(f*math.pi)*(s>0),.10*f*(1+s*.4)]),-.9*f,(s*.5,1.*f,1))
        u=1-f; P.arm('L',tuple(np.array([.45,1.25,.35])*u+np.array([.72,.10,-1.05])*f),(1,-.2,-.2)).arm('R',tuple(np.array([-.45,1.35,.25])*u+np.array([-.66,.10,-1.30])*f),(-1,-.2,-.2))
    if kind=='lord':
        def dieL(P,t): dieF(P,min(1.1,t*.36))
        A['death']=clip(J,3.0,dieL)
    else: A['death']=clip(J,1.1,dieF); A['death2']=clip(J,1.05,dieB)
    return A,sp

KINDS=dict(walker=walker,shroud=shroud,runner=runner,armored=armored,spitter=spitter,lord=lord)
def make(name,out,quick=False):
    print(name); b,S,blood,tris=KINDS[name](); tex=512 if quick else (2048 if name=='lord' else 1024)
    m=build(b.s,S,.0075,tris,tex,blood,PAR,soft=.022,ss=1 if quick else 2)
    g=GLB(); ids=g.rig(BONES,PAR,[b.J[n] for n in BONES]); mat=g.material(m,name); me=g.mesh(m,name,mat); mn=g.node(name='body',mesh=me,skin=0); A,sp=anims(name,b)
    g.j['scenes'][0]['nodes']=[g.node(name=name,children=[ids[0],mn],extras={k:round(v,4) for k,v in sp.items()})]
    for k,(t,Q,o) in A.items(): g.anim(k,t,ids,Q,o)
    g.save(f'{out}/{name}.glb')
if __name__=='__main__':
    import os; os.makedirs(sys.argv[1],exist_ok=True)
    for n in (sys.argv[2].split(',') if len(sys.argv)>2 else KINDS): make(n,sys.argv[1],len(sys.argv)>3)
