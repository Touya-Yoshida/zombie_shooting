"""人型の骨組みと肉付け、衣装の部品"""
import numpy as np, math
from sdf import Shape, euler
BONES=['hips','spine','chest','neck','head','jaw','clavL','armL','foreL','handL','fingL','clavR','armR','foreR','handR','fingR','thighL','shinL','footL','thighR','shinR','footR']
PAR=[-1,0,1,2,3,4,2,6,7,8,9,2,11,12,13,14,0,16,17,0,19,20]
B={n:i for i,n in enumerate(BONES)}

def joints(h=1., wide=1., arm=1., hunch=0.):
    J=dict(hips=(0,.98,0),spine=(0,1.10,-.005),chest=(0,1.28,-.01),neck=(0,1.50,-.015),head=(0,1.585,.005),jaw=(0,1.655,.02),
      clavL=(.03,1.44,0),armL=(.19*wide,1.43,-.015),thighL=(.095*wide**.5,.95,0),shinL=(.108*wide**.5,.52,.012),footL=(.113*wide**.5,.09,-.02))
    a=np.array(J['armL']); d=np.array([.60,-.80,.02]); d/=np.linalg.norm(d)
    J['foreL']=tuple(a+d*.29*arm); d2=np.array([.52,-.84,.12]); d2/=np.linalg.norm(d2)
    J['handL']=tuple(np.array(J['foreL'])+d2*.265*arm); J['fingL']=tuple(np.array(J['handL'])+d2*.085*arm)
    for k in list(J):
        if k.endswith('L'): x,y,z=J[k]; J[k[:-1]+'R']=(-x,y,z)
    return {k:np.array(v,float)*h for k,v in J.items()}

class Body:
    def __init__(s,h=1.,fat=1.,muscle=1.,belly=0.,wide=1.,arm=1.,armr=1.,head=1.08,legr=1.):
        s.h,s.fat,s.J=h,fat,joints(h,wide,arm); s.s=Shape(); s.wide=wide; s.armr=armr; s.legr=legr; s.hs=head; J=s.J; S=s.s; f=fat*h; m=muscle
        c=lambda a,b,ra,rb,bn,k=.05,g=0:S.cone(tuple(a),tuple(b),ra*f,rb*f,k*h,g,B[bn])
        w=wide
        # 胴
        S.ell((0,.985*h,-.005*h),(.150*f*w,.105*f,.108*f),k=.06*h,bone=B['hips'])
        S.ell((0,1.115*h,.004*h+belly*.05*h),(.128*f*w+belly*.09*h,.115*f+belly*.06*h,.092*f+belly*.12*h),k=.07*h,bone=B['spine'])
        S.ell((0,1.315*h,-.005*h),(.158*f*w,.155*f,.108*f),k=.07*h,bone=B['chest'])
        for q in(1,-1):
            S.ell((q*.075*h*w,1.375*h,.065*h),(.078*f*m,.055*f*m,.045*f*m),(.2,q*.25,q*-.25),k=.035*h,bone=B['chest'])   # 胸
            S.ell((q*.085*h*w,1.36*h,-.075*h),(.07*f*m,.085*f*m,.04*f*m),k=.04*h,bone=B['chest'])
            S.cone((q*.035*h,1.47*h,-.03*h),(q*.17*h*w,1.445*h,-.02*h),.045*f*m,.05*f*m,.05*h,0,B['clavL' if q>0 else 'clavR'])
        c(J['neck']-np.array([0,.04*h,0]),J['head'],.058,.050,'neck',.04)
        for q,L in((1,'L'),(-1,'R')):
            a,e,w_,fi=J['arm'+L],J['fore'+L],J['hand'+L],J['fing'+L]; r=armr
            S.ell(tuple(a+np.array([q*.005,-.012,0])*h),(.062*f*m*r,.066*f*m*r,.062*f*m*r),k=.05*h,bone=B['arm'+L])
            c(a,e,.049*m*r,.037*r,'arm'+L); mid=a*.5+e*.5
            S.ell(tuple(mid+np.array([0,.01,.018])*h),(.036*f*m*r,.07*f*m*r,.034*f*m*r),(0,0,q*.64),k=.04*h,bone=B['arm'+L])
            c(e,e*.6+w_*.4,.040*r,.043*m*r,'fore'+L); c(e*.6+w_*.4,w_,.041*m*r,.026*r,'fore'+L)
            s.hand(w_,fi,q,r,'hand'+L,'fing'+L)
            t,kn,an=J['thigh'+L],J['shin'+L],J['foot'+L]; r=legr
            c(t+np.array([0,.02,0])*h,kn,.086*r,.052*r,'thigh'+L,.05); S.ell(tuple(t*.55+kn*.45+np.array([0,.0,.022])*h),(.055*f*r,.14*f*r,.05*f*r),k=.05*h,bone=B['thigh'+L])
            S.ell(tuple(kn+np.array([0,.0,.022])*h),(.040*f*r,.046*f*r,.036*f*r),k=.03*h,bone=B['shin'+L])
            c(kn,an,.050*r,.030*r,'shin'+L); S.ell(tuple(kn*.68+an*.32+np.array([0,0,-.030])*h),(.044*f*m*r,.095*f*r,.042*f*m*r),k=.04*h,bone=B['shin'+L])
            c(an+np.array([0,-.045,-.035])*h,an+np.array([q*.012,-.055,.13])*h,.034,.030,'foot'+L,.03); S.ell(tuple(an+np.array([q*.016,-.062,.13])*h),(.043*f,.024*f,.05*f),k=.02*h,bone=B['foot'+L])
        # あとで頭
    def hand(s,w,f,q,r,bh,bf,claw=0.):
        S,h=s.s,s.h; d=(f-w)/np.linalg.norm(f-w); side=np.array([0,.1,1.]); side-=d*side.dot(d); side/=np.linalg.norm(side); nrm=np.cross(d,side)*q
        z=h*r**.6
        S.cone(tuple(w),tuple(f),.030*z,.034*z,.025*h,0,B[bh]); S.ell(tuple(w*.4+f*.6),(.018*z,.045*z,.040*z),(0,0,q*.55),k=.02*h,bone=B[bh])
        for i,(o,l) in enumerate(((-.030,.070),(-.010,.082),(.010,.078),(.029,.062))):
            a=f+side*o*z*-1; a2=a+(d*.72+nrm*-.28+side*-o*1.2)*l*.55*z; a3=a2+(d*.62-nrm*.62)*l*.55*z
            S.cone(tuple(a),tuple(a2),.0125*z,.0115*z,.010*h,0,B[bf]); S.cone(tuple(a2),tuple(a3),.0115*z,.0085*z,.006*h,0,B[bf])
            S.cone(tuple(a3),tuple(a3+(d*.5-nrm*.8)*.018*z),.0075*z,.003*z,.002*h,1,B[bf])
        t=w+(f-w)*.35+side*.034*z; t2=t+(d*.7+side*.75)*.040*z; t3=t2+(d*.9+side*.1-nrm*.3)*.035*z
        S.cone(tuple(t),tuple(t2),.015*z,.013*z,.014*h,0,B[bh]); S.cone(tuple(t2),tuple(t3),.0125*z,.009*z,.006*h,0,B[bh])
    def headskull(s,jawopen=.35,eyes=True,nose=True,ears=True,brow=1.,gaunt=1.,eye=.0125,mouth=1.):
        S,h=s.s,s.h; o=s.J['head']; z=h*s.hs; H,Jw=B['head'],B['jaw']; P=lambda x,y,d:tuple(o+np.array([x,y,d])*z)
        S.ell(P(0,.112,-.012),(.077*z,.088*z,.096*z),k=.03*h,bone=H); S.ell(P(0,.066,.035),(.060*z,.060*z,.056*z),k=.03*h,bone=H)
        for q in(1,-1):
            S.ell(P(q*.045,.066,.056),(.024*z,.014*z,.026*z),(0,q*.5,q*.2),k=.018*h,bone=H)      # 頬骨
            S.cone(P(q*.012,.106,.084),P(q*.052,.112,.060),.013*z*brow,.011*z*brow,.014*h,0,H)     # 眉
            S.ell(P(q*.030,.088,.094),(.0195*z,.0155*z,.024*z),k=.010*h,bone=H,op=1)               # 眼窩
            S.ell(P(q*.046,.030,.050),(.018*z*gaunt,.026*z,.020*z),k=.016*h,bone=H,op=1)           # こけた頬
            if eyes: S.ell(P(q*.030,.088,.074),(eye*z,)*3,k=0,g=6,bone=H)
            if ears: S.ell(P(q*.078,.080,-.012),(.008*z,.026*z,.016*z),(0,q*.4,0),k=.008*h,bone=H)
        if nose:
            S.cone(P(0,.098,.082),P(0,.066,.104),.008*z,.012*z,.010*h,0,H); S.ell(P(0,.058,.104),(.009*z,.009*z,.013*z),k=.004*h,bone=H,op=1)
        # 口: 上あごと下あごを離す
        g=.018+.05*jawopen*mouth
        S.ell(P(0,.030-g*.35,.080),(.030*z,g*z*.62,.040*z),k=.010*h,bone=H,op=1)
        c=P(0,.010-g*.5,.034); S.cone(P(.045,.030,.0),P(.020,-.008-g*.55,.072),.015*z,.015*z,.02*h,0,Jw); S.cone(P(-.045,.030,.0),P(-.020,-.008-g*.55,.072),.015*z,.015*z,.02*h,0,Jw)
        S.cone(P(.020,-.008-g*.55,.074),P(-.020,-.008-g*.55,.074),.016*z,.016*z,.014*h,0,Jw); S.ell(P(0,.0,.035),(.036*z,.018*z,.040*z),k=.02*h,bone=Jw)
        for i in range(-3,4):
            a=i*.0085; zz=.088-abs(i)**2*.0016
            S.cone(P(a,.030,zz),P(a,.017-(.006 if abs(i)==2 else 0),zz+.001),.0046*z,.003*z,.001*h,1,H)
            S.cone(P(a,.002-g*.55,zz-.004),P(a,.014-g*.55,zz-.003),.0044*z,.003*z,.001*h,1,Jw)
        return s
    def ribs(s,side=1,y=1.24):
        """脇腹がえぐれて肋骨が見える"""
        S,h=s.s,s.h; c=(side*.088*h,y*h,.075*h)
        S.ell(c,(.085*h,.088*h,.072*h),k=.02*h,op=1,bone=B['chest'])
        S.ell((side*.045*h,y*h,.012*h),(.085*h,.100*h,.062*h),k=.02*h,g=7,bone=B['chest'])
        for i in range(4):
            yy=(y+.062-i*.040)*h; prev=None
            for j in range(6):
                a=.05+j*.33; p=(side*math.sin(a)*.135*h*s.wide,yy-j*.010*h,math.cos(a)*.098*h)
                if prev: S.cone(prev,p,.0088*h,.0085*h,.006*h,1,B['chest'])
                prev=p
        return s
    def hair(s,length=.0,vol=1.,front=True,seed=0):
        S,h=s.s,s.h; o=s.J['head']; z=h*s.hs; P=lambda x,y,d:tuple(o+np.array([x,y,d])*z); H=B['head']; r=np.random.default_rng(seed)
        S.ell(P(0,.128,-.026),(.083*z*vol,.084*z*vol,.098*z*vol),k=.01*h,g=5,bone=H); S.ell(P(0,.070,.120),(.07*z,.085*z,.075*z),k=.012*h,g=5,bone=H,op=1)
        n=22
        for i in range(n):
            a=(i/n)*math.tau*.80+math.tau*.10; l=length*(.7+.6*r.random()); x,zz=math.sin(a)*.074*vol,math.cos(a)*.078*vol-.02
            if not front and zz>.03: continue
            p0=P(x*.9,.13,zz*.9); p1=P(x*1.12,.05-l*.4,zz*1.12); p2=P(x*1.2+r.normal()*.012,.04-l,zz*1.15+r.normal()*.012)
            S.cone(p0,p1,.020*z,.014*z,.016*h,5,H); 
            if length>.02: S.cone(p1,p2,.014*z,.003*z,.01*h,5,H if l<.12 else B['neck'])
        return s
    # ---- 衣装 ----
    def pants(s,r=1.18,end=.75,g=3,flare=0.):
        S,h=s.s,s.h; f=s.fat*h
        S.ell((0,.975*h,-.005*h),(.165*f*s.wide,.120*f,.122*f),k=.05*h,g=g,bone=B['hips'])
        for L in'LR':
            t,kn,an=s.J['thigh'+L],s.J['shin'+L],s.J['foot'+L]; e=kn+(an-kn)*end
            S.cone(tuple(t),tuple(kn),.098*f*r*s.legr/1.1,(.066+flare*.03)*f*r*s.legr,.05*h,g,B['thigh'+L]); S.cone(tuple(kn),tuple(e),(.064+flare*.03)*f*r*s.legr,(.050+flare*.055)*f*r*s.legr,.03*h,g,B['shin'+L])
        return s
    def top(s,r=1.12,sleeve=.9,g=2,wide=0.,collar=True,hem=.92):
        S,h=s.s,s.h; f=s.fat*h; w=s.wide
        S.ell((0,1.33*h,-.005*h),(.170*f*r*w,.165*f*r,.125*f*r),k=.05*h,g=g,bone=B['chest']); S.ell((0,1.12*h,.002*h),(.145*f*r*w,.16*f*r,.112*f*r),k=.07*h,g=g,bone=B['spine'])
        S.cone((0,1.03*h,0),(0,hem*h,0),.135*f*r*w,.150*f*r*w,.05*h,g,B['hips'])
        for q,L in((1,'L'),(-1,'R')):
            a,e,wr=s.J['arm'+L],s.J['fore'+L],s.J['hand'+L]; ra=s.armr
            S.cone((q*.05*h,1.45*h,-.02*h),tuple(a),.062*f*r,.074*f*r*ra,.05*h,g,B['clav'+L]); el=min(1,sleeve*2)
            S.cone(tuple(a),tuple(a+(e-a)*el),.070*f*r*ra,(.052+wide*.02)*f*r*ra,.03*h,g,B['arm'+L])
            if sleeve>.5: k=(sleeve-.5)*2; S.cone(tuple(e),tuple(e+(wr-e)*k),(.054+wide*.02)*f*r*ra,(.046+wide*.07)*f*r*ra,.03*h,g,B['fore'+L])
        if collar: S.cone((.055*h,1.50*h,-.03*h),(-.005*h,1.30*h,.112*f*r),.016*h,.014*h,.008*h,9,B['chest']); S.cone((-.055*h,1.50*h,-.03*h),(.005*h,1.30*h,.114*f*r),.016*h,.014*h,.008*h,9,B['chest']); S.cone((.055*h,1.50*h,-.035*h),(-.055*h,1.50*h,-.035*h),.018*h,.018*h,.02*h,9,B['chest'])
        return s
    def obi(s,y=1.04,r=1.,g=9,t=.02):
        S,h=s.s,s.h; f=s.fat*h; S.ell((0,y*h,0),(.163*f*r*s.wide,.048*h,.130*f*r),k=0,g=g,bone=B['hips']); return s
