"""祓い手(プレイヤー)五人。素顔は見せず、それぞれ違う面をつける。 python heroes.py 出力先 [名前] [q]"""
import sys, numpy as np, math
from body import *; from bake import *; from rigs import *; from enemies import sty
A3=lambda *v:np.array(v,float)
def hero(h=1.,fat=.92,muscle=.95,head=1.0,**k):
    b=Body(h,fat,muscle,head=head,**k); S=b.s; S.p=[q for q in S.p if q[10]!=1]
    o=b.J['head']; z=h*head; P=lambda x,y,d:tuple(o+A3(x,y,d)*z); H=B['head']
    S.ell(P(0,.105,-.012),(.074*z,.090*z,.092*z),k=.03,bone=H); S.ell(P(0,.050,.022),(.054*z,.064*z,.056*z),k=.03,bone=H)
    for q in(1,-1): S.ell(P(q*.074,.072,-.008),(.008*z,.026*z,.015*z),(0,q*.4,0),k=.006,bone=H)
    b.P=P; b.z=z; b.H=H; return b
def paint(b,bones,g):
    for q in b.s.p:
        if q[10]==0 and q[12]==0 and BONES[int(q[11])] in bones: q[10]=g
def mask(b,rx=.064,ry=.084,chin=1.,slit=(.026,.0050,.18),nose=.010,full=True):
    """面: 顔から少し浮いた板。目は細く切って奥を光らせる"""
    S,P,z,H=b.s,b.P,b.z,b.H
    S.ell(P(0,.070,.030),(rx*z,ry*z,.072*z),k=0,g=1,bone=H); S.ell(P(0,.022*chin,.046),(.036*z,.040*z,.046*z),k=.02,g=1,bone=H)
    S.box(P(0,.07,-.050),(.12*z,.16*z,.066*z),g=1,op=1,k=.004,bone=H)
    if nose: S.cone(P(0,.100,.096),P(0,.060,.106),.004*z,nose*z,.012,1,H)
    for q in(1,-1):
        S.ell(P(q*.030,.086,.100),(slit[0]*.72*z,slit[1]*z,.03*z),(0,0,q*slit[2]),k=.002,g=1,op=1,bone=H); S.ell(P(q*.030,.086,.078),(.017*z,.007*z,.010*z),(0,0,q*slit[2]),k=0,g=6,bone=H)
def coat(b,g=2,end=.52,rx=(.150,.27),rz=(.118,.235),y=1.06,folds=13,amp=.05,slit=(.02,.30),back=0.,trim=9,edge=.012):
    """腰から広がる裾。裾と前の割れに縁取り"""
    S,h,w=b.s,b.h,b.wide*b.fat/.92; A=((0,y*h,-.004),(0,end*h,-.03),(rx[0]*h*w,rz[0]*h*w),(rx[1]*h*w,rz[1]*h*w)); k=dict(folds=folds,amp=amp,slit=slit,back=back,bone=B['hips'])
    S.cloth(*A,g=g,**k)
    if trim: S.cloth(*A,g=trim,thick=.0085,band=edge/((y-end)*h)*1.6,**k); S.cloth(*A,g=trim,thick=.0085,band=-edge,**k) if slit[1]>.05 else None
def cape(b,g=3,end=.50,top=1.475,rx=(.115,.33),rz=(.075,.26),front=1.75,folds=9,amp=.06,trim=9,cz=-.05,bone='chest'):
    S,h=b.s,b.h; A=((0,top*h,-.015),(0,end*h,cz),(rx[0]*h*b.wide,rz[0]*h),(rx[1]*h*b.wide,rz[1]*h)); k=dict(folds=folds,amp=amp,slit=(front*.62,front),bone=B[bone])
    S.cloth(*A,g=g,**k)
    if trim: S.cloth(*A,g=trim,thick=.0085,band=.02/((top-end)*h),**k)
def jacket(b,g=2,r=1.045,sleeve=.96,cuff=None,wide=0.,puff=0.):
    """体に沿った上着。肩・胸・くびれを残す"""
    S,J,h=b.s,b.J,b.h; f=b.fat*h; w=b.wide
    S.ell((0,1.345*h,-.004*h),(.172*f*r*w,.148*f*r,.120*f*r),k=.05*h,g=g,bone=B['chest']); S.cone((0,1.24*h,0),(0,1.08*h,0),.128*f*r*w,.112*f*r*w,.06*h,g,B['spine']); S.ell((0,1.14*h,.004*h),(.140*f*r*w,.13*f*r,.108*f*r),k=.05*h,g=g,bone=B['spine']); S.ell((0,1.03*h,0),(.150*f*r*w,.075*h,.118*f*r),k=.05*h,g=g,bone=B['hips'])
    for q,L in((1,'L'),(-1,'R')):
        a,e,wr=J['arm'+L],J['fore'+L],J['hand'+L]; ra=b.armr; S.cone((q*.05*h,1.455*h,-.02*h),tuple(a),.052*f*r,(.066+puff*.03)*f*r*ra,.045*h,g,B['clav'+L]); S.cone(tuple(a),tuple(e),(.064+puff*.03)*f*r*ra,.049*f*r*ra,.03*h,g,B['arm'+L]); x=e+(wr-e)*sleeve; S.cone(tuple(e),tuple(x),.049*f*r*ra,(.041+wide*.06)*f*r*ra,.02*h,g,B['fore'+L])
        if cuff: c=e+(wr-e)*(sleeve-.24); S.cone(tuple(c),tuple(x),(.052+wide*.045)*f*r*ra,(.053+wide*.07)*f*r*ra,.003,cuff,B['fore'+L]); d=(wr-e)/np.linalg.norm(wr-e)*.004; S.cone(tuple(c-d),tuple(c+d),(.055+wide*.045)*f*r*ra,(.055+wide*.045)*f*r*ra,0,9,B['fore'+L])
        if wide>.5: d*=250; [S.cone(tuple(x+d*.020),tuple(x+d*.17),(.044+wide*.062)*f*r*ra,(.066+wide*.09)*f*r*ra,.004,gg,B['fore'+L],op=1) for gg in(g,cuff)]
def collar(b,g=2,top=1.545,r=.078,open_=.42,trim=9,flare=1.18):
    S,h=b.s,b.h; A=((0,top*h,-.020*h),(0,1.462*h,-.014*h),(r*flare*h,r*.92*flare*h),(r*1.10*h,r*1.0*h)); k=dict(folds=3,amp=0.,slit=(open_,open_*.35),bone=B['neck'],thick=.0068)
    S.cloth(*A,g=g,**k)
    if trim: S.cloth(*A,g=trim,**{**k,'thick':.0088},band=-.009)
def belt(b,y=1.045,g=8,r=1.0,buckle=4,t=.020):
    S,h=b.s,b.h; w=b.wide*b.fat/.92; S.cloth((0,(y+t)*h,0),(0,(y-t)*h,0),(.147*h*w*r,.117*h*w*r),(.150*h*w*r,.120*h*w*r),folds=2,amp=0,thick=.010,g=g,bone=B['hips'])
    if buckle: S.box((0,y*h,.124*h*w*r),(.030,.024,.007),r=.004,k=0,g=buckle,bone=B['hips']); S.box((0,y*h,.131*h*w*r),(.019,.014,.006),r=.003,k=0,g=g,bone=B['hips'])
def boots(b,g,top=.55):
    paint(b,('footL','footR'),g); S,J,h=b.s,b.J,b.h
    for q,L in((1,'L'),(-1,'R')):            # つま先・靴底・かかと
        a=J['foot'+L]; S.ell(tuple(a+A3(q*.010,-.050,.060)*h),(.045*h,.036*h,.105*h),k=.02,g=g,bone=B['foot'+L]); S.ell(tuple(a+A3(q*.012,-.058,.135)*h),(.043*h,.028*h,.048*h),k=.015,g=g,bone=B['foot'+L])
        S.box(tuple(a+A3(q*.010,-.080,.062)*h),(.042*h,.012*h,.100*h),r=.008,k=.004,g=g,bone=B['foot'+L]); S.box(tuple(a+A3(q*.004,-.080,-.040)*h),(.038*h,.014*h,.036*h),r=.006,k=.004,g=g,bone=B['foot'+L]); S.ell(tuple(a+A3(q*.006,-.010,.012)*h),(.050*h,.050*h,.056*h),k=.03,g=g,bone=B['foot'+L])
    for L in'LR': k,a=J['shin'+L],J['foot'+L]; S.cone(tuple(k*(1-top)+a*top),tuple(a),.056*h,.044*h,.02,g,B['shin'+L]); S.cone(tuple(k*(1-top)+a*top),tuple(k*(1-top)+a*top-A3(0,.014,0)),.060*h,.060*h,.004,9,B['shin'+L])
def _lapel(b,g=9):
    S,h=b.s,b.h; f_=b.h*b.fat*1.24
    for q in(1,-1): S.cone((q*.060*h,1.485*h,.01*h),(q*.028*h,1.28*h,.118*f_),.015*h,.017*h,.006,g,B['chest']); S.cone((q*.028*h,1.28*h,.118*f_),(q*.030*h,1.06*h,.110*f_),.010*h,.009*h,.006,g,B['spine'])
def spikes(b,pts,r=.026,g=5):
    for a,c,k in pts: b.s.cone(b.P(*a),b.P(*c),r*k*b.z,.003,.014,g,b.H)
def side(b):
    for q,L in((1,'L'),(-1,'R')): yield q,L,b.J['arm'+L],b.J['fore'+L],b.J['hand'+L]
def surf(b,x,y,r=1.045):
    """上着の胸の表面の z"""
    f=b.fat*b.h*r; t=1-(x/(.172*f*b.wide))**2-((y-1.345*b.h)/(.30*f))**2; return .120*f*math.sqrt(max(.05,t))
def flame():
    b=hero(1.03,.93,1.0,wide=1.03); b.leg=2; b.pants(1.02,.6,g=2); jacket(b,2,1.05,.97,cuff=3); coat(b,2,.56,(.150,.265),(.118,.250),slit=(.02,.44),amp=.045); boots(b,8,.12); belt(b); collar(b,2); cape(b,3,.42,rx=(.165,.345),rz=(.130,.300),front=1.80,cz=-.085); S,P,h=b.s,b.P,b.h; mask(b,slit=(.028,.0052,-.22)); b.hair(.035,.99,seed=2); paint(b,('handL','handR','fingL','fingR'),7)
    spikes(b,[((.02,.19,.03),(.055,.16,.105),1),((-.02,.19,.03),(-.045,.15,.110),1.1),((.0,.20,.02),(.012,.165,.115),.9),((-.05,.18,.0),(-.085,.10,.07),1),((.05,.18,.0),(.088,.11,.065),1),((.03,.19,-.03),(.07,.235,-.10),1.2),((-.03,.19,-.03),(-.06,.24,-.09),1.2),((0,.20,-.02),(0,.26,-.08),1.2)])
    for q,L,a,e,w in side(b):
        S.cone(P(q*.030,.140,.082),P(q*.044,.190,.110),.013*b.z,.008*b.z,.006,4,b.H); S.cone(P(q*.044,.190,.110),P(q*.040,.240,.105),.008*b.z,.002,.003,4,b.H)
        S.box(tuple(a+A3(-q*.030,.066,0)),(.062,.009,.050),(0,0,-q*.20),.005,0,4,B['clav'+L])
        for i in range(9): S.cone(tuple(a+A3(q*.030,.050,-.044+i*.011)),tuple(a+A3(q*.044,.004,-.044+i*.011)),.0055,.0045,0,9,B['clav'+L])
        for i in range(5): y=(1.40-i*.066)*h; x=q*(.070-.007*i)*h; S.ell((x,y,surf(b,x,y)+.006),(.0115,.0115,.008),k=0,g=4,bone=B['chest' if i<2 else 'spine'])
        y0,y1=1.44*h,1.09*h; S.cone((q*.100*h,y0,surf(b,.100*h,y0)-.002),(q*.052*h,y1,.112*h),.0065,.0065,0,9,B['chest'])
    for i in range(4): y=(1.40-i*.066)*h; x=(.070-.007*i)*h; S.cone((-x,y,surf(b,x,y)+.004),(x,y,surf(b,x,y)+.004),.0045,.0045,0,9,B['chest' if i<2 else 'spine'])
    for j in(0,1):                            # 飾緒
        prev=None
        for i in range(12): t=i/11; x=(.165-.115*t)*h; y=(1.44-(.15+.05*j)*math.sin(t*2.6))*h; p=(x,y,surf(b,x,y)+.012+.010*math.sin(t*3)); prev and S.cone(prev,p,.0062,.0062,0,9,B['chest']); prev=p
    for i,(x,y) in enumerate(((-.085,1.40),(-.112,1.375),(-.095,1.352))): S.ell((x*h,y*h,surf(b,x*h,y*h)+.005),(.016,.016,.006),k=0,g=(4,3,4)[i],bone=B['chest'])
    return b,sty(g1=[.16,.012,.010,.34,.028,.020,.40,0,0,0,0,0,.05],g2=[.011,.020,.055,.022,.038,.092,.78,0,0,0,.0012,.35,.05],g3=[.16,.010,.010,.30,.022,.018,.80,0,0,0,.0012,.35,.05],g4=[.60,.40,.12,.85,.62,.24,.30,1,0,0,0,0,0],g5=[.010,.009,.010,.030,.026,.028,.58,0,0,0,0,0,0],g6=[1,.32,.05,1,.32,.05],g7=[.60,.58,.54,.76,.74,.70,.8,0,0,0,.001,.35,.02],g8=[.014,.011,.010,.034,.028,.025,.40,0,0,0,0,0,.05],g9=[.52,.33,.09,.74,.50,.17,.46,.7,0,0,0,0,.02])
def mage():
    b=hero(.93,.80,.72,wide=.88,head=1.10,legr=.78); b.leg=8; jacket(b,2,1.06,.94,cuff=3,wide=1.15,puff=.35); coat(b,2,.36,(.138,.36),(.112,.33),y=1.06,folds=17,amp=.055,slit=(0,0),edge=.018); coat(b,3,.60,(.146,.335),(.120,.305),y=1.055,folds=15,amp=.06,slit=(.10,.75),edge=.012); b.pants(.95,.5,g=8); boots(b,8,.12); belt(b,1.05,9,1.03,None,.024); collar(b,3,1.53,.074,.5); S,P,z,H,h=b.s,b.P,b.z,b.H,b.h
    cape(b,3,1.265,1.475,(.105,.262),(.078,.190),front=.34,folds=15,amp=.035,cz=-.005); mask(b,.058,.080,slit=(.030,.0050,.30),nose=.006)
    for q in(1,-1): S.cone(P(q*.044,.130,.060),P(q*.060,.225,.050),.024*z,.003,.012,1,H); S.cone(P(q*.046,.135,.076),P(q*.058,.205,.064),.011*z,.002,.002,9,H); S.ell(P(q*.030,.108,.099),(.013*z,.003*z,.006*z),(0,0,q*.35),k=0,g=3,bone=H); S.ell(P(q*.045,.056,.088),(.011*z,.0035*z,.006*z),(0,0,-q*.3),k=0,g=3,bone=H)   # 狐の耳と紅
    S.cone(P(0,.052,.100),P(0,.040,.132),.020*z,.009*z,.016,1,H); S.ell(P(0,.043,.140),(.007*z,.005*z,.005*z),k=0,g=3,bone=H)
    b.hair(.26,1.02,seed=6); spikes(b,[((.03,.19,.03),(.060,.13,.095),1),((-.03,.19,.03),(-.055,.13,.098),1),((0,.20,.02),(-.004,.150,.110),.9)])
    for q in(1,-1): spikes(b,[((q*.07,.13,-.01),(q*.115,-.20,.04),1.5),((q*.07,.10,-.03),(q*.135,-.30,-.01),1.4)])
    n=24                                    # つばの広い帽子
    for i in range(n): a=i/n*math.tau; S.ell(P(math.sin(a)*.115,.175+.016*math.cos(a*2),math.cos(a)*.115-.022),(.058*z,.006*z,.058*z),(.18*math.cos(a),0,-.18*math.sin(a)),k=.012,g=2,bone=H)
    S.cone(P(0,.180,-.022),P(.010,.300,-.045),.082*z,.044*z,.02,2,H); S.cone(P(.010,.300,-.045),P(.060,.385,-.085),.044*z,.016*z,.02,2,H); S.cone(P(.060,.385,-.085),P(.115,.372,-.105),.016*z,.006*z,.012,2,H); S.cone(P(0,.190,-.022),P(0,.212,-.024),.0845*z,.0815*z,.0,9,H)
    S.ell(P(.0,.205,.066),(.018*z,.018*z,.012*z),k=0,g=6,bone=H); S.ell(P(.115,.360,-.105),(.011*z,)*3,k=0,g=9,bone=H)
    for i in range(5): a=i*math.tau/5; S.ell(P(.060+.020*math.sin(a),.205+.020*math.cos(a),.058),(.014*z,.014*z,.006*z),(0,.7,0),k=.002,g=3,bone=H)
    S.ell((0,1.462*h,.092*h),(.017,.017,.012),k=0,g=6,bone=B['chest'])
    for q in(1,-1): S.ell((q*.045,1.450*h,.090*h),(.040,.022,.013),(0,0,q*.35),k=.004,g=9,bone=B['chest']); S.cone((q*.012,1.445*h,.095*h),(q*.040,1.32*h,.135*h),.008,.016,.003,9,B['chest'])
    f=b.J['fingL']; S.ell(tuple(f+A3(.03,-.03,.09)),(.042,)*3,k=0,g=6,bone=B['handL'])
    return b,sty(g0=[.42,.235,.165,.56,.335,.245,.5,0,0,0,0,.002,0],g1=[.58,.55,.52,.74,.71,.67,.42,0,0,0,0,0,.02],g2=[.060,.012,.050,.105,.024,.090,.80,0,0,0,.0012,.35,.03],g3=[.46,.075,.21,.62,.14,.32,.78,0,0,0,.0012,.35,.02],g5=[.46,.09,.20,.72,.20,.34,.55,0,0,0,0,0,0],g6=[1,.25,.60,1,.25,.60],g8=[.045,.016,.035,.085,.035,.065,.5,0,0,0,0,0,.05],g9=[.58,.38,.14,.80,.56,.25,.42,.7,0,0,0,0,0])
def stand():
    b=hero(1.10,1.02,1.45,wide=1.18,arm=1.05,armr=1.12,head=.94); b.leg=3; b.pants(1.02,.66,g=3); paint(b,('chest','spine'),3); jacket_=None; S,P,h,z,H=b.s,b.P,b.h,b.z,b.H
    f=b.fat*h; w=b.wide; S.cloth((0,1.475*h,-.012*h),(0,1.03*h,0),(.150*h*w,.150*h),(.158*h*w,.132*h),folds=5,amp=.018,slit=(.95,.62),g=2,bone=B['chest'],thick=.010); S.cloth((0,1.475*h,-.012*h),(0,1.03*h,0),(.150*h*w,.150*h),(.158*h*w,.132*h),folds=5,amp=.018,slit=(.95,.62),g=9,bone=B['chest'],thick=.0125,band=-.020)
    S.ell((0,1.355*h,-.012*h),(.168*f*w,.13*f,.108*f),k=.03*h,g=3,bone=B['chest']); coat(b,2,.30,(.158,.32),(.126,.29),y=1.05,folds=15,amp=.055,slit=(.50,.62),edge=.018); boots(b,8,.12); mask(b,slit=(.030,.0065,-.30),nose=.013); collar(b,2,1.60,.082,.95,flare=1.45); belt(b,1.045,8,1.08)
    b.hair(.05,1.02,seed=9); spikes(b,[((q*.05,.17,-.03),(q*.13,.20+.06*i,-.10-.02*i),1.3) for q in(1,-1) for i in range(3)]+[((0,.20,-.03),(0,.33,-.10),1.4),((.03,.19,.03),(.05,.27,.03),1.1),((-.03,.19,.03),(-.05,.27,.03),1.1)])
    for q,L,a,e,w_ in side(b):
        S.cone(tuple(e*.62+w_*.38),tuple(e*.05+w_*.95),.056*h,.048*h,0,4,B['fore'+L])
        for t in(.38,.66,.95): c=e+(w_-e)*t; d=(w_-e)/np.linalg.norm(w_-e)*.007; S.cone(tuple(c-d),tuple(c+d),.063*h-.010*t,.063*h-.010*t,.002,9,B['fore'+L])
        S.cone(P(q*.020,.030,.094),P(q*.026,.068,.112),.006*z,.002,.0,4,H)
        for i in range(3): S.ell(tuple(a+A3(q*(.004+.026*i),.075-.040*i,0)*h),((.112-.006*i)*h,.050*h,(.112-.004*i)*h),(0,0,-q*(.35+.25*i)),k=.0,g=4,bone=B['arm'+L]); S.ell(tuple(a+A3(q*(.004+.026*i),.056-.040*i,0)*h),((.117-.006*i)*h,.020*h,(.117-.004*i)*h),(0,0,-q*(.35+.25*i)),k=0,g=9,bone=B['arm'+L])
        S.ell(tuple(a+A3(q*.050,.100,.072)*h),(.020,)*3,k=0,g=6,bone=B['arm'+L])
    for i in range(17):                       # 太い鎖
        t=i/16; x=(.135-.27*t)*h; S.ell((x,(1.455-.20*math.sin(math.pi*t))*h,(.112+.052*math.sin(math.pi*t))*h),(.018,.013,.013),(0,0,(-1)**i*.6),k=0,g=4,bone=B['chest'])
    S.ell((0,1.245*h,.166*h),(.030,.036,.014),k=0,g=4,bone=B['chest']); S.ell((0,1.245*h,.178*h),(.015,.019,.010),k=0,g=6,bone=B['chest'])
    return b,sty(g0=[.36,.20,.135,.50,.295,.21,.5,0,0,0,0,.0008,0],g1=[.42,.27,.07,.66,.45,.14,.32,.9,0,0,0,0,.05],g2=[.055,.018,.130,.100,.040,.215,.75,0,0,0,.0012,.35,.05],g3=[.012,.011,.016,.030,.027,.038,.8,0,0,0,.001,.35,.05],g4=[.55,.36,.10,.8,.56,.2,.30,1,0,0,0,0,0],g5=[.012,.010,.016,.035,.030,.045,.55,0,0,0,0,0,0],g6=[.12,1,.72,.12,1,.72],g8=[.02,.014,.012,.05,.036,.03,.42,0,0,0,0,0,.05],g9=[.04,.30,.25,.07,.44,.37,.42,.5,0,0,0,0,0])
def sword():
    b=hero(1.0,.86,.92,wide=.98); b.leg=3; b.pants(.98,.6); jacket(b,2,1.05,.97,cuff=8); coat(b,2,.30,(.140,.31),(.112,.29),y=1.05,folds=11,amp=.05,slit=(.06,.50),back=.32,trim=4,edge=.010); boots(b,8,.10); S,P,h,z,H=b.s,b.P,b.h,b.z,b.H; mask(b,.060,.080,slit=(.026,.0055,-.10),nose=0); paint(b,('handL','handR','fingL','fingR'),8); collar(b,2,1.575,.080,.62,trim=4,flare=1.34); belt(b,1.045,8)
    S.cone(P(0,.070,.092),P(0,.030,.180),.024*z,.004,.018,1,H); b.hair(.06,1.01,seed=12)
    spikes(b,[((.02,.19,.03),(.060,.10,.105),1.1),((-.03,.19,.03),(-.030,.11,.118),1.2),((-.01,.20,.0),(.020,.12,.120),1),((.06,.17,-.01),(.100,.04,.055),1.1),((-.06,.17,-.01),(-.100,.03,.05),1.1),((.0,.20,-.06),(.05,.23,-.13),1),((-.02,.19,-.07),(-.06,.20,-.14),1)])
    for q,L,a,e,w in side(b):                 # 銀の縁、肩当て、革帯
        for (x0,y0),(x1,y1) in(((.070,1.455),(.040,1.30)),((.040,1.30),(.048,1.075))): S.cone((q*x0*h,y0*h,surf(b,x0*h,y0*h)+.002),(q*x1*h,y1*h,surf(b,x1*h,y1*h)+.002 if y1>1.2 else .106*h),.0062,.0062,.002,4,B['chest'])
        for t in(.28,.50): c=a+(e-a)*t; d=(e-a)/np.linalg.norm(e-a)*.009; S.cone(tuple(c-d),tuple(c+d),.066*b.fat*h-.010*t,.065*b.fat*h-.010*t,.001,8,B['arm'+L]); S.box(tuple(c+A3(q*.050,.028,.022)),(.012,.012,.006),(0,q*1.0,0),.002,0,4,B['arm'+L])
    a=b.J['armL']
    for i in range(3): S.ell(tuple(a+A3(.010+.020*i,.050-.034*i,0)),(.076-.005*i,.026,.078-.003*i),(0,0,-(.35+.25*i)),k=.0,g=8,bone=B['armL']); S.ell(tuple(a+A3(.010+.020*i,.041-.034*i,0)),(.079-.005*i,.012,.081-.003*i),(0,0,-(.35+.25*i)),k=0,g=4,bone=B['armL'])
    prev=None
    for i in range(14): t=i/13; x=(-.125+.25*t)*h; y=(1.435-.37*t)*h; p=(x,y,surf(b,x,y)+.006 if y>1.16*h else .110*h); prev and S.cone(prev,p,.014,.014,.002,8,B['chest' if t<.6 else 'spine']); prev=p
    for t in(.30,.55): x=(-.125+.25*t)*h; y=(1.435-.37*t)*h; S.box((x,y,surf(b,x,y)+.020),(.016,.018,.005),(0,0,-.9),.003,0,4,B['chest'])
    S.cone((-.17,1.52,-.155),(.16,.92,-.185),.022,.016,0,8,B['chest']); S.cone((-.17,1.52,-.155),(-.235,1.64,-.150),.013,.012,0,4,B['chest'])
    f=b.J['fingR']; w=b.J['handR']; c=f*.8+w*.2+A3(.005,-.01,.02); d=A3(-.10,-.42,.90); d/=np.linalg.norm(d); rx=math.atan2(-d[1],math.hypot(d[0],d[2])); ry=math.atan2(d[0],d[2])
    S.cone(tuple(c-d*.11),tuple(c+d*.07),.0115,.0115,0,9,B['handR']); S.box(tuple(c+d*.082),(.045,.010,.012),(rx,ry,0),.004,0,4,B['handR']); S.box(tuple(c+d*.50),(.0155,.0040,.42),(rx,ry,0),.003,0,4,B['handR']); S.box(tuple(c+d*.50),(.0045,.0052,.40),(rx,ry,0),.001,0,6,B['handR'])
    return b,sty(g1=[.035,.035,.042,.085,.085,.10,.34,.1,0,0,0,0,.05],g2=[.012,.013,.018,.028,.030,.040,.50,0,0,0,.0010,0,.03],g3=[.010,.010,.013,.026,.026,.034,.8,0,0,0,.001,.35,.05],g4=[.42,.46,.54,.68,.73,.82,.30,1,0,0,0,0,0],g5=[.007,.007,.009,.026,.026,.034,.55,0,0,0,0,0,0],g6=[.25,.80,1,.25,.80,1],g8=[.030,.022,.018,.070,.052,.040,.42,0,0,0,0,0,.05],g9=[.10,.12,.15,.22,.25,.30,.5,.4,0,0,0,0,0])
def shiki():
    b=hero(.99,.86,.90,wide=.95); b.leg=3; S,P,h,z,H=b.s,b.P,b.h,b.z,b.H; jacket(b,3,1.03,.90,wide=.2)
    for L,q in(('L',1),('R',-1)):            # 袴: 左右の筒にひだ
        t,a=b.J['thigh'+L],b.J['foot'+L]; S.cloth((q*.070*h,.99*h,0),(a[0]+q*.020,.135*h,-.022*h),(.100*h,.120*h),(.140*h,.155*h),folds=10,amp=.06,g=3,bone=B['thigh'+L],k=.01)
    S.ell((0,.985*h,0),(.158*h,.075*h,.124*h),k=.03,g=3,bone=B['hips']); boots(b,8,.55); belt(b,1.05,9,1.03,None,.026)
    # 羽織: 前の開いた長い上着と広い袖
    S.cloth((0,1.480*h,-.015*h),(0,.50*h,-.03*h),(.105*h,.082*h),(.310*h,.275*h),folds=12,amp=.045,slit=(.55,.52),g=2,bone=B['chest'],thick=.0075); S.cloth((0,1.480*h,-.015*h),(0,.50*h,-.03*h),(.105*h,.082*h),(.310*h,.275*h),folds=12,amp=.045,slit=(.55,.52),g=9,bone=B['chest'],thick=.0100,band=-.026); S.cloth((0,1.480*h,-.015*h),(0,.50*h,-.03*h),(.105*h,.082*h),(.310*h,.275*h),folds=12,amp=.045,slit=(.55,.52),g=9,bone=B['chest'],thick=.0095,band=.020)
    for q,L,a,e,w in side(b):
        S.cone((q*.06*h,1.455*h,-.02*h),tuple(a),.060*h,.070*h,.04*h,2,B['clav'+L]); S.cone(tuple(a),tuple(e),.068*h,.066*h,.03*h,2,B['arm'+L]); x=e+(w-e)*.72; S.cone(tuple(e),tuple(x),.066*h,.092*h,.03*h,2,B['fore'+L]); d=(w-e)/np.linalg.norm(w-e); S.cone(tuple(x-d*.010),tuple(x+d*.004),.0955*h,.0960*h,.0,9,B['fore'+L]); S.cone(tuple(x+d*.035),tuple(x+d*.16),.078*h,.090*h,0,2,B['fore'+L],op=1); S.cone(tuple(x+d*.035),tuple(x+d*.16),.078*h,.090*h,0,9,B['fore'+L],op=1)
        S.ell(tuple(a+A3(q*.052,-.05,.020)),(.012,.026,.026),(0,0,q*.6),k=0,g=1,bone=B['arm'+L])
    b.hair(.05,1.03,seed=21); spikes(b,[((math.sin(a)*.05,.15+.03*math.cos(a*3),math.cos(a)*.05-.02),(math.sin(a)*.16,.20+.05*math.sin(i*2.3),math.cos(a)*.135-.03),1.35) for i,a in enumerate(np.linspace(0,math.tau,15)[:-1])]+[((.02*q,.19,.0),(.05*q,.32,-.02),1.3) for q in(1,-1)])
    # 布面: 紙の札を額から垂らす
    S.box(P(0,.052,.104),(.050*z,.088*z,.0045*z),(.06,0,0),.004,0,1,H); S.cone(P(-.074,.142,.030),P(-.052,.142,.090),.006*z,.006*z,0,8,H); S.cone(P(.074,.142,.030),P(.052,.142,.090),.006*z,.006*z,0,8,H); S.cone(P(-.052,.142,.090),P(.052,.142,.090),.006*z,.006*z,0,8,H)
    S.ell(P(0,.080,.108),(.030*z,.015*z,.006*z),(.06,0,0),k=0,g=8,bone=H); S.ell(P(0,.080,.113),(.011*z,.011*z,.005*z),k=0,g=6,bone=H)
    for y in(.034,.012,-.010): S.box(P(0,y,.108),(.030*z if y>0 else .012*z,.0040*z,.003*z),(.06,0,0),.001,0,8,H)
    collar(b,3,1.535,.074,.40,trim=None); 
    for i in range(20): t=i/19*math.tau; c=math.cos(t); S.ell((math.sin(t)*.100*h,(1.42-.12*c*(1 if c>0 else .15)+.02)*h,(c*.128+(.016 if c>0 else -.020))*h),(.0125,)*3,k=0,g=4 if i%5 else 6,bone=B['chest'])
    for i,x in enumerate((-.10,-.035,.035,.10)): S.box((x*1.1,.935*h,(.150-.16*abs(x))*h),(.021,.064,.0040),(-.10,x*3,x*.8),.001,0,1,B['hips']); S.box((x*1.1,.945*h,(.156-.16*abs(x))*h),(.004,.040,.0030),(-.10,x*3,x*.8),.001,0,8,B['hips'])
    return b,sty(g1=[.50,.45,.35,.62,.56,.45,.85,0,0,0,.0005,1,.03],g2=[.030,.022,.085,.056,.044,.140,.80,0,0,0,.0012,.35,.03],g3=[.008,.009,.016,.018,.020,.034,.85,0,0,0,.0010,.35,.05],g4=[.10,.045,.022,.20,.09,.045,.4,0,0,0,0,0,0],g5=[.008,.008,.012,.028,.027,.04,.55,0,0,0,0,0,0],g6=[.45,.32,1,.45,.32,1],g8=[.012,.008,.010,.030,.020,.024,.6,0,0,0,0,0,.05],g9=[.20,.15,.50,.32,.26,.70,.6,0,0,0,0,1,0])
HERO=dict(flame=flame,mage=mage,stand=stand,sword=sword,shiki=shiki)
def anims(n,b):
    J,h=b.J,b.h; F={L:J['foot'+L] for L in'LR'}; tau=math.tau
    # それぞれの構え
    PO=dict(flame=(dict(L=(.24,.93,-.02),R=(-.20,1.36,.36)),.02,.10),mage=dict(L=(.26,1.22,.34),R=(-.30,1.02,.18)),stand=(dict(L=(.30,1.18,.34),R=(-.34,1.05,.10)),0,0),sword=dict(L=(.30,.96,.10),R=(-.34,.98,.16)),shiki=dict(L=(.045,1.24,.33),R=(-.045,1.24,.33)))
    p=PO[n]; p=p[0] if isinstance(p,tuple) else p
    CA=dict(flame=dict(L=(.22,.95,-.10),R=(-.14,1.48,.58)),mage=dict(L=(.24,1.44,.52),R=(-.24,1.44,.52)),stand=dict(L=(.30,1.12,.20),R=(-.06,1.36,.66)),sword=dict(L=(.40,1.15,-.10),R=(.12,1.20,.56)),shiki=dict(L=(.10,1.20,.46),R=(-.04,1.52,.44)))[n]
    wide={'stand':.13,'sword':.08,'flame':.05,'mage':.02,'shiki':.04}[n]
    sp={'mage':.15,'shiki':.35,'sword':.4}.get(n,1.)
    def body(P,t,u):
        s=math.sin(t/3*tau); P.off=np.array([.006*s,(-.03*h-.05*u)*(.4+.6*sp),.05*u]); 
        P.leg('L',F['L']+A3(wide,0,(.09+.10*u)*sp)*h,knee=(.25,0,1)); P.leg('R',F['R']+A3(-wide,0,(-.08-.06*u)*sp)*h,knee=(-.35,0,1),yaw=-.35)
        P.r('hips',0,-.16).r('spine',.03+.012*s+.08*u,.05).r('chest',.03+.018*s+.08*u,.05+.25*u).r('head',-.03-.10*u,.10-.22*u+.03*math.sin(t/3*tau+1),.03)
        for L,q in(('L',1),('R',-1)):
            a=(A3(*p[L])*(1-u)+A3(*CA[L])*u)*h+A3(0,.010*s,0); P.arm(L,a,(q*.8,-.8,-.25)); 
        if n in('flame','mage'): P.r('handR',-1.0*(u if n=='flame' else .3)).r('handL',-.9*(u if n=='mage' else 0)-(.6 if n=='mage' else 0))
    return dict(idle=clip(J,3.,lambda P,t:body(P,t,0),n=36),cast=clip(J,1.4,lambda P,t:body(P,0,float(lerpk([(0,0),(.22,-.25),(.40,1),(.75,.92),(1.4,0)],t)))))
def make(n,out,quick=False):
    print(n); b,S=HERO[n](); S[0][13]=1.
    if S[0][0]<.2: S[0][:13]=[.42,.235,.165,.56,.335,.245,.5,0,0,0,0,.002,0]
    for q in b.s.p:                          # 服の下の地肌は服と同じ材質にして突き抜けを消す
        if q[10]==0 and q[12]==0:
            k=BONES[int(q[11])]
            if k in('thighL','thighR','shinL','shinR','hips'): q[10]=b.leg
            elif n!='stand' and k in('chest','spine','clavL','clavR','armL','armR','foreL','foreR'): q[10]=3 if n=='shiki' else 2
    m=build(b.s,S,.0056,20000,512 if quick else 1024,(),PAR,soft=.02,ss=1 if quick else 2)
    g=GLB(); ids=g.rig(BONES,PAR,[b.J[k] for k in BONES]); mt=g.material(m,n); me=g.mesh(m,n,mt); g.j['scenes'][0]['nodes']=[g.node(name='hero_'+n,children=[ids[0],g.node(name='body',mesh=me,skin=0)])]
    for k,(t,Q,o) in anims(n,b).items(): g.anim(k,t,ids,Q,o)
    g.save(f'{out}/hero_{n}.glb')
if __name__=='__main__':
    for n in(sys.argv[2].split(',') if len(sys.argv)>2 else HERO): make(n,sys.argv[1],len(sys.argv)>3)
