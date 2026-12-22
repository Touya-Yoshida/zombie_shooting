"""符号付き距離場(SDF)で造形し、低ポリ化とテクスチャ生成まで行う共通部。座標は glTF と同じ Y 上・+Z 正面。"""
import math, numpy as np
from numba import njit, prange

# prim 行: [type, ax,ay,az, bx,by,bz, ra,rb, k, group, bone, op, m00..m22]  type 0=丸い円錐 1=楕円体 2=丸い箱
NC = 22

class Shape:
    def __init__(self): self.p = []
    def cone(self, a, b, ra, rb=None, k=.03, g=0, bone=0, op=0):
        rb = ra if rb is None else rb
        self.p.append([0, *a, *b, ra, rb, k, g, bone, op, 1,0,0, 0,1,0, 0,0,1]); return self
    def ell(self, c, r, rot=(0,0,0), k=.03, g=0, bone=0, op=0):
        self.p.append([1, *c, *r, 0, 0, k, g, bone, op, *euler(*rot).T.ravel()]); return self
    def box(self, c, h, rot=(0,0,0), r=.01, k=.01, g=0, bone=0, op=0):
        self.p.append([2, *c, *h, r, 0, k, g, bone, op, *euler(*rot).T.ravel()]); return self
    def cloth(self, top, bottom, rt, rb, folds=14, amp=.05, slit=(0,0), back=0., thick=.0065, band=0., k=0, g=2, bone=0, op=0):
        """布の筒。上下の楕円をつなぎ、裾ほど深いひだを付ける。slit=前の割れ(上,下の半角) band>0=裾の帯だけ band<0=割れの縁だけ"""
        self.p.append([3, *top, *bottom, rt[0], rb[0], k, g, bone, op, rt[1], rb[1], thick, folds, amp, slit[0], slit[1], back, band]); return self
    def arr(self): return np.array(self.p, dtype=np.float64)

def euler(x, y, z):
    cx,sx,cy,sy,cz,sz = math.cos(x),math.sin(x),math.cos(y),math.sin(y),math.cos(z),math.sin(z)
    X=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Y=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Z=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return Y@X@Z

@njit(cache=True, fastmath=True)
def prim(q, x, y, z):
    t = q[0]
    if t == 0:
        ax,ay,az = x-q[1],y-q[2],z-q[3]; bx,by,bz = q[4]-q[1],q[5]-q[2],q[6]-q[3]
        l = bx*bx+by*by+bz*bz
        h = 0. if l < 1e-12 else min(1., max(0., (ax*bx+ay*by+az*bz)/l))
        dx,dy,dz = ax-bx*h,ay-by*h,az-bz*h
        return math.sqrt(dx*dx+dy*dy+dz*dz) - (q[7]+(q[8]-q[7])*h)
    if t == 3:
        m = max(max(q[7],q[8]),max(q[13],q[14]))*(1+1.35*q[17])+q[15]; e = max(math.sqrt((x-(q[1]+q[4])*.5)**2+(z-(q[3]+q[6])*.5)**2)-m-.06,max(y-q[2],q[5]-y))
        if e > .04: return e*.9          # 遠い所は外形だけで済ませる
        yy = min(q[2],max(q[5],y)); u = (q[2]-yy)/(q[2]-q[5]); X = x-q[1]-(q[4]-q[1])*u; Z = z-q[3]-(q[6]-q[3])*u
        rx = q[7]+(q[8]-q[7])*u; rz = q[13]+(q[14]-q[13])*u; a = X/rx; c = Z/rz; rad = math.sqrt(a*a+c*c)+1e-6; L = math.sqrt(X*X+Z*Z)+1e-6; R = L/rad; th = math.atan2(a,c); at = abs(th)
        w = q[17]*u**1.15*(math.sin(q[16]*th+.6)+.35*math.sin(q[16]*2.27*th+1.9)); d = abs(L-R*(1+w))-q[15]; dy = y-yy
        s = 0.; sl = q[18]+(q[19]-q[18])*u
        if at < sl: s = (sl-at)*R
        if q[20] > 0 and 3.14159-at < q[20]*u: s = max(s,(q[20]*u-(3.14159-at))*R)
        if q[21] > 0: s = max(s,(q[2]-q[5])*max(0.,1-q[21]-u))
        elif q[21] < 0: s = max(s,(at-sl)*R+q[21])
        e = max(d,0.); f = math.sqrt(e*e+dy*dy+max(s,0.)**2); return (f if f > 1e-9 else d)*.82
    px,py,pz = x-q[1],y-q[2],z-q[3]
    lx = q[13]*px+q[14]*py+q[15]*pz; ly = q[16]*px+q[17]*py+q[18]*pz; lz = q[19]*px+q[20]*py+q[21]*pz
    if t == 1:
        a,b,c = lx/q[4],ly/q[5],lz/q[6]; k0 = math.sqrt(a*a+b*b+c*c)
        a/=q[4];b/=q[5];c/=q[6]; k1 = math.sqrt(a*a+b*b+c*c)
        return -min(q[4],q[5],q[6]) if k1 < 1e-9 else k0*(k0-1)/k1
    r = q[7]; a,b,c = abs(lx)-q[4]+r,abs(ly)-q[5]+r,abs(lz)-q[6]+r
    return math.sqrt(max(a,0)**2+max(b,0)**2+max(c,0)**2)+min(max(a,max(b,c)),0.)-r

@njit(cache=True, fastmath=True)
def groups(P, x, y, z, G, out):
    """group ごとの距離。op 0=滑らかに足す 1=削る(同じ group のみ)"""
    for g in range(G): out[g] = 9.
    for i in range(P.shape[0]):
        q = P[i]; d = prim(q,x,y,z); g = int(q[10]); k = q[9]; o = out[g]
        if q[12] == 0:
            h = max(k-abs(o-d),0.)/k if k > 0 else 0.
            out[g] = min(o,d)-h*h*k*.25
        else:
            h = max(k-abs(o+d),0.)/k if k > 0 else 0.
            out[g] = max(o,-d)+h*h*k*.25

@njit(cache=True, fastmath=True)
def _h(i,j,k):
    n = (i*374761393 + j*668265263 + k*1274126177) & 0xffffffff
    n = ((n ^ (n>>13))*1274126177) & 0xffffffff
    return ((n ^ (n>>16)) & 0xffff)/65535.

@njit(cache=True, fastmath=True)
def noise(x,y,z):
    i,j,k = math.floor(x),math.floor(y),math.floor(z); f,g,h = x-i,y-j,z-k
    f=f*f*(3-2*f); g=g*g*(3-2*g); h=h*h*(3-2*h); i,j,k=int(i),int(j),int(k)
    def l(a,b,t): return a+(b-a)*t
    return l(l(l(_h(i,j,k),_h(i+1,j,k),f),l(_h(i,j+1,k),_h(i+1,j+1,k),f),g),
             l(l(_h(i,j,k+1),_h(i+1,j,k+1),f),l(_h(i,j+1,k+1),_h(i+1,j+1,k+1),f),g),h)

@njit(cache=True, fastmath=True)
def fbm(x,y,z,o):
    s,a,t = 0.,.5,0.
    for _ in range(o):
        s += a*noise(x,y,z); t += a; a *= .5; x,y,z = x*2.03+7.1,y*2.03+3.7,z*2.03+1.3
    return s/t

@njit(cache=True, fastmath=True)
def cell(x,y,z):
    """近い2点までの距離の差。ひび・血管・うろこに使う"""
    i,j,k = int(math.floor(x)),int(math.floor(y)),int(math.floor(z)); a=b=9.
    for u in range(-1,2):
        for v in range(-1,2):
            for w in range(-1,2):
                X,Y,Z=i+u,j+v,k+w
                d=(X+_h(X,Y,Z)-x)**2+(Y+_h(X+57,Y,Z)-y)**2+(Z+_h(X,Y+91,Z)-z)**2
                if d<a: b=a; a=d
                elif d<b: b=d
    return math.sqrt(b)-math.sqrt(a)

@njit(cache=True, fastmath=True)
def sst(a,b,x):
    t = min(1.,max(0.,(x-a)/(b-a))); return t*t*(3-2*t)
