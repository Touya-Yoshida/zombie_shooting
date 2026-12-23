"""手の型を解く。関節は人が曲がる向きと範囲だけに限り、指どうし・手のひらへのめり込みを罰して最小にする。
python hand_poses.py > ../../src/render/handShapes.js"""
import numpy as np, json
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation as Ro
from hand import C,R
F=list(C); U=lambda v:np.asarray(v,float)/np.linalg.norm(v); FLEX=np.array([1.38,1.72,1.02]); REST=np.array([.09,.13,.08])
D={f:U(C[f][1]-C[f][0]) for f in F}; L={f:[np.linalg.norm(C[f][i+1]-C[f][i]) for i in range(3)] for f in F}; AX={f:U(np.cross(D[f],[0,0,-1])) for f in F}
def finger(f,a,sp=0.):
    """a: 三つの関節の曲げ(rad) sp: 付け根の開閉(+Z まわり)"""
    q=Ro.from_rotvec([0,0,sp]); o=[C[f][0]]; 
    for i in range(3): q=q*Ro.from_rotvec(AX[f]*a[i]); o.append(o[-1]+q.apply(D[f]*L[f][i]))
    return np.array(o)
def thumb(v):
    q=Ro.from_rotvec(v[:3]); o=[C['thumb'][0]]
    for i,b in enumerate((0,v[3],v[4])): q=q*Ro.from_rotvec(AX['thumb']*b); o.append(o[-1]+q.apply(D['thumb']*L['thumb'][i]))
    return np.array(o),q
def curl(c): return REST+FLEX*c
def close(f,c,k=1.):  # 曲げるほど指をそろえる
    a=np.arctan2(-D[f][0],D[f][1]); return -a*(.45+.62*min(1,c*1.4))*k
def seg(p0,p1,q0,q1,n=7):
    t=np.linspace(0,1,n)[:,None]; A=p0+(p1-p0)*t; B=q0+(q1-q0)*t; return np.linalg.norm(A[:,None]-B[None],axis=2)
def hit(T,O,skip=0):
    c=0.
    for i in range(3):
        for f,P in O.items():
            for j in range(3):
                d=seg(T[i],T[i+1],P[j],P[j+1]); m=(R['thumb'][i+1]+R[f][j+1])*.93; c+=np.maximum(0,m-d.min())**2*(0. if (f,j) in (skip or ()) and i==2 else 1.)
        # 手のひら(平たい箱)
        for t in(.3,.65,1.): p=T[i]*(1-t)+T[i+1]*t; dx=np.maximum(0,abs(p[0]-.004)-.030); dy=max(0,p[1]-.088,.030-p[1]); c+=max(0,.0125+R['thumb'][i+1]*.9-np.sqrt(dx*dx+dy*dy+p[2]**2))**2*(i>0)
    return c
def solve(cost,x0,B):
    best=None; g=np.random.default_rng(1)
    for n in range(14):
        x=np.array(x0)+(g.normal(size=len(x0))*.25 if n else 0); x=np.clip(x,*zip(*B)); r=minimize(cost,x,method='L-BFGS-B',bounds=B,options=dict(maxiter=160)); best=r if best is None or r.fun<best.fun else best
    return best.x,best.fun
TB=[(-1.1,1.1)]*3+[(-.05,.95),(-.15,1.15)]; soft=lambda v:.00002*(np.sum(np.square(v[:3]))+.3*(v[4]-.7*v[3])**2)
def hold(cs): return {f:finger(f,curl(c),close(f,c)) for f,c in zip(F[1:],cs)}
out={}
def pack(cs,v,mid=None): return dict(curl=[round(float(c),3) for c in cs],thumb=[round(float(a),4) for a in v],**({'middle':[round(float(a),4) for a in mid]} if mid is not None else {}))
def wrap(cs,x0,where):
    O=hold(cs)
    def J(v): T,_=thumb(v); return np.sum((T[3]-where(O))**2)+30*hit(T,O)+soft(v)
    v,e=solve(J,x0,TB); return v,e,O
# 握り: 親指は人差し指と中指の中節の外側へ重ねる
over=lambda O:(O['index'][2]*.45+O['index'][1]*.15+O['middle'][2]*.40)+np.array([.000,-.006,-.0165])
for n,cs in dict(fist=(1,1,1,1),grip=(.80,.84,.88,.92)).items():
    v,e,O=wrap(cs,(0,.6,-.5,.5,.6),over); out[n]=pack(cs,v); import sys; print(n,round(e*1e6,1),file=sys.stderr)
# 指さし: 親指は中指の上
cs=(0,.97,1,1); v,e,O=wrap(cs,(0,.6,-.5,.4,.4),lambda O:O['middle'][1]*.4+O['middle'][2]*.6+np.array([-.003,-.004,-.0165])); out['point']=pack(cs,v); print('point',round(e*1e6,1),file=sys.stderr)
# 指を鳴らす前: 中指と親指の腹を合わせ、薬指と小指は手のひらへ
def pads(x):
    m=x[5:8]; M=finger('middle',m,x[8]); T,q=thumb(x[:5]); dm=U(M[3]-M[2]); nm=(Ro.from_rotvec([0,0,x[8]])*Ro.from_rotvec(AX['middle']*sum(m))).apply([0,0,-1]); nt=q.apply([0,0,-1]); return M,T,nm,nt
def J(x):
    M,T,nm,nt=pads(x); a=M[2]*.35+M[3]*.65; b=T[2]*.35+T[3]*.65; O=hold((.15,.5,.93,.97)); O['middle']=M; gap=R['middle'][3]+R['thumb'][3]+.0006
    return 6*np.sum((a+nm*gap-b)**2)+.0012*(1+nm@nt)+30*hit(T,O,{('middle',2)})+.00003*((x[6]-1.15*x[5])**2+(x[7]-.45*x[6])**2)+soft(x[:5])+.0002*x[8]**2
x,e=solve(J,(0,.5,-.4,.3,.3,.8,.9,.4,0),TB+[(.2,1.45),(.2,1.5),(.0,.75),(-.12,.16)]); print('ready',round(e*1e6,1),'向き',round(float(pads(x)[2]@pads(x)[3]),2),file=sys.stderr); out['ready']=pack((.15,.5,.93,.97),x[:5],x[5:9])
# 鳴らした後: 中指は親指の付け根を打ち、親指は人差し指の脇へ抜ける
cs=(.20,.99,.95,.98); v,e,O=wrap(cs,(0,.2,-.2,.2,.1),lambda O:O['index'][1]*.35+O['index'][2]*.65+np.array([-.015,.0,-.012])); out['done']=pack(cs,v); print('done',round(e*1e6,1),file=sys.stderr)
cs=(.22,.27,.31,.36); v,e,O=wrap(cs,(0,.1,-.1,.1,.2),lambda O:np.array([-.058,.098,-.040])); out['relax']=pack(cs,v); print('relax',round(e*1e6,1),file=sys.stderr)
out['open']=pack((.02,.0,.0,.03),(0,-.05,.10,.0,.0)); out['up']=pack((1,1,1,1),(-.25,-.45,.50,-.05,-.1)); 
cs=(.05,.05,.05,.05); v,e,O=wrap(cs,(0,.6,-.5,.5,.6),lambda O:np.array([.004,.060,-.034])); out['tuck']=pack(cs,v)
print('// tools/models/hand_poses.py が作る。手で書き換えない。\n// curl: 人差し指から小指の曲げ  thumb: 付け根の回転3つと第一・第二関節の曲げ  middle: 中指だけ三関節と開閉を直接指定'); print('export const SHAPES = '+json.dumps(out,ensure_ascii=False)+';'); print('export const HAND = '+json.dumps(dict(flex=FLEX.tolist(),rest=REST.tolist()))+';')
