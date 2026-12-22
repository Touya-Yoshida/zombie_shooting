"""動き。骨は世界軸の回転だけで表す。足は接地位置から逆算して滑りをなくす"""
import numpy as np, math
from body import BONES, PAR, B
def q(ax,ay=0,az=0):
    def a(v,x): s=math.sin(x/2); return np.array([v[0]*s,v[1]*s,v[2]*s,math.cos(x/2)])
    return mul(a((0,1,0),ay),mul(a((1,0,0),ax),a((0,0,1),az)))
def mul(a,b):
    x,y,z,w=a; X,Y,Z,W=b
    return np.array([w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z])
def inv(a): return np.array([-a[0],-a[1],-a[2],a[3]])
def rot(a,v): u=a[:3]; v=np.asarray(v,float); t=2*np.cross(u,v); return v+a[3]*t+np.cross(u,t)
def between(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b); r=np.r_[np.cross(a,b),1+a.dot(b)]; return r/np.linalg.norm(r)
class Pose:
    def __init__(s,J): s.J=J; s.Q=np.tile([0,0,0,1.],(len(BONES),1)); s.off=np.zeros(3)
    def r(s,n,x=0,y=0,z=0): s.Q[B[n]]=mul(s.Q[B[n]],q(x,y,z)); return s
    def world(s,n):
        i=B[n]; ch=[]
        while i>=0: ch.append(i); i=PAR[i]
        D=np.array([0,0,0,1.]); p=s.J['hips']+s.off; last='hips'
        for i in ch[::-1]:
            nm=BONES[i]
            if nm!='hips': p=p+rot(D,s.J[nm]-s.J[last])
            D=mul(D,s.Q[i]); last=nm
        return p,D
    def leg(s,L,foot,pitch=0.,knee=(0,0,1.),yaw=0.):
        """足首を foot(世界)へ。膝は knee の向きへ"""
        J=s.J; hp,Dh=s.world('hips'); hip=hp+rot(Dh,J['thigh'+L]-J['hips']); t0=J['shin'+L]-J['thigh'+L]; s0=J['foot'+L]-J['shin'+L]
        a,b=np.linalg.norm(t0),np.linalg.norm(s0); d=np.asarray(foot,float)-hip; l=min(np.linalg.norm(d),(a+b)*.999); d/=np.linalg.norm(d); l=max(l,abs(a-b)*1.05)
        ca=(a*a+l*l-b*b)/(2*a*l); k=np.asarray(knee,float); k-=d*k.dot(d); k/=np.linalg.norm(k); th=d*ca+k*math.sqrt(max(0,1-ca*ca)); kn=hip+th*a; sh=hip+d*l-kn
        Dt=between(t0,th); Ds=mul(between(rot(Dt,s0),sh),Dt); s.Q[B['thigh'+L]]=mul(inv(Dh),Dt); s.Q[B['shin'+L]]=mul(inv(Dt),Ds); s.Q[B['foot'+L]]=mul(inv(Ds),q(pitch,yaw)); return s
    def arm(s,L,hand,elbow=(0,-1.,-.3)):
        J=s.J; cp,Dc=s.world('clav'+L); sh=cp+rot(Dc,J['arm'+L]-J['clav'+L]); u0=J['fore'+L]-J['arm'+L]; f0=J['hand'+L]-J['fore'+L]
        a,b=np.linalg.norm(u0),np.linalg.norm(f0); d=np.asarray(hand,float)-sh; l=np.linalg.norm(d); d/=l; l=min(l,(a+b)*.995); l=max(l,abs(a-b)*1.05)
        ca=(a*a+l*l-b*b)/(2*a*l); k=np.asarray(elbow,float); k-=d*k.dot(d); k/=np.linalg.norm(k); up=d*ca+k*math.sqrt(max(0,1-ca*ca)); el=sh+up*a; fo=sh+d*l-el
        Du=between(u0,up); Df=mul(between(rot(Du,f0),fo),Du); s.Q[B['arm'+L]]=mul(inv(Dc),Du); s.Q[B['fore'+L]]=mul(inv(Du),Df); return s
def sm(a,b,t): t=min(1,max(0,(t-a)/(b-a))); return t*t*(3-2*t)
def lerpk(keys,t):
    """[(時刻,値)...] をなめらかに補間"""
    if t<=keys[0][0]: return np.asarray(keys[0][1],float)
    for (a,x),(b,y) in zip(keys,keys[1:]):
        if t<=b: u=sm(a,b,t); return np.asarray(x,float)*(1-u)+np.asarray(y,float)*u
    return np.asarray(keys[-1][1],float)

def stride(p,duty,step,lift):
    """歩行周期 p の足の前後位置と高さ、足首の角度。接地中は一定の速さで後ろへ流れる"""
    p%=1
    if p<duty: u=p/duty; return step*(.5-u),0.,lerpk([(0,-.28),(.18,0),(.62,0),(1,.5)],u)
    u=(p-duty)/(1-duty); return step*(-.5+sm(0,1,u)),lift*math.sin(math.pi*u)**1.2,lerpk([(0,.5),(.35,.75),(1,-.28)],u)

def locomotion(J,h,T,duty,step,lift,fn,n=24,drop=.04,sway=.02,drag=0.):
    out=[];off=[];F={L:J['foot'+L] for L in'LR'}
    for i in range(n+1):
        c=i/n; P=Pose(J); 
        bob=math.cos(c*4*math.pi)*.016*h*(1 if duty>.5 else -2.2); P.off=np.array([math.sin(c*2*math.pi)*sway*h,-drop*h+bob,0]); P.r('hips',0,math.sin(c*2*math.pi)*.13,math.sin(c*2*math.pi)*.05)
        fn(P,c)
        for L,ph in(('L',0.),('R',.5)):
            z,y,pt=stride(c+ph,duty,step*h,lift*h*(1-(drag if L=='R' else 0)))
            f=F[L]+np.array([0,y,z]); hy=max(0.,math.sin(max(0,pt)))*.09*h; P.leg(L,f+np.array([0,hy,0]),pt)
        out.append(P.Q.copy()); off.append(J['hips']+P.off)
    return np.linspace(0,T,n+1),np.array(out),np.array(off)

def clip(J,T,fn,n=None):
    n=n or max(6,round(T*24)); out=[];off=[]
    for i in range(n+1): P=Pose(J); fn(P,i/n*T); out.append(P.Q.copy()); off.append(J['hips']+P.off)
    return np.linspace(0,T,n+1),np.array(out),np.array(off)
