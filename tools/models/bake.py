"""SDF → 低ポリ + UV + テクスチャ(色/法線/AO・粗さ・金属/発光) + 骨の重み → GLB"""
import io, json, math, struct, numpy as np
from numba import njit, prange
from skimage.measure import marching_cubes
import fast_simplification, xatlas
from PIL import Image
from sdf import groups, noise, fbm, cell, sst, prim

G = 10   # 0肌 1骨 2布上 3布下 4金属 5髪 6発光 7肉 8革木 9飾り

@njit(cache=True, fastmath=True)
def field(P, S, x, y, z, det, out):
    """S[g] = [色lo3, 色hi3, 粗さ, 金属, 発光, 破れ, しわ, 凹凸, 汚れ]。距離と材質番号を返す"""
    groups(P, x, y, z, G, out)
    K = S[1,13]; I = 1/K; x*=K; y*=K; z*=K
    for g in (2,3,9):
        if out[g] < .12*I:
            if S[g,9] > 0:
                n = fbm(x*9+g*5, y*7, z*9, 3)
                out[g] += I*.05*sst(1-S[g,9], 1.08-S[g,9], n)
            if S[g,10] > 0:
                out[g] += I*S[g,10]*(fbm(x*16+y*3, y*4.5, z*16, 2)-.5)*2 + I*S[g,10]*.35*math.sin(y*30+fbm(x*6,y*3,z*6,2)*22)
    if det:
        if out[0] < .05*I:
            c = cell(x*26, y*26, z*26); v = cell(x*7+3, y*5, z*7)
            out[0] += I*(S[0,11]*((fbm(x*40,y*40,z*40,3)-.5)*1.6 - .5*(1-sst(0,.16,c))) - S[0,11]*1.3*(1-sst(0,.07,v))*(1-S[0,13]))
        if out[7] < .05*I: out[7] += I*(.006*math.sin(y*210+fbm(x*20,y*20,z*20,2)*9) + .006*(fbm(x*50,y*50,z*50,2)-.5))
        if out[1] < .05*I: out[1] += I*(1-.85*S[0,13])*(.003*(fbm(x*60,y*22,z*60,3)-.5) + .003*(1-sst(0,.06,cell(x*18,y*18,z*18))))
        for g in (2,3,9):
            if out[g] < .05*I: out[g] += I*(.0005*(math.sin(x*620)*math.sin(y*620)+math.sin(z*620)*math.sin(y*620))*S[g,11])
        if out[4] < .05*I: out[4] += I*(.0035*(1-sst(0,.05,cell(x*13,y*13,z*13)))*S[4,11] + .003*(fbm(x*60,y*60,z*60,2)-.5))
        if out[5] < .05*I: out[5] += I*(.007*(noise(x*95,y*9,z*95)-.5)*2)
        if out[8] < .05*I: out[8] += I*(.004*(fbm(x*70,y*8,z*70,3)-.5)*2)
    b = 0
    for g in range(1,G):
        if out[g] < out[b]: b = g
    d = out[b]
    # 境目をわずかになじませる
    for g in range(G):
        if g != b:
            h = max(.012*I-(out[g]-out[b]),0.)/(.012*I)
            d -= h*h*.003*I
    return d, b

@njit(parallel=True, cache=True, fastmath=True)
def grid(P, S, lo, n, h):
    V = np.empty((n[0],n[1],n[2]), np.float32)
    for i in prange(n[0]):
        o = np.empty(G)
        for j in range(n[1]):
            k = 0
            while k < n[2]:
                d,_ = field(P,S,lo[0]+i*h,lo[1]+j*h,lo[2]+k*h,False,o)
                V[i,j,k] = d
                # 遠い所は飛ばす
                s = int(min(8, max(0, abs(d)*.45/h-1))); q = 1
                while q <= s and k+q < n[2]:
                    V[i,j,k+q] = d; q += 1
                k += 1+s
    return V

@njit(cache=True, fastmath=True)
def grad(P,S,x,y,z,e,det,o):
    a = field(P,S,x+e,y,z,det,o)[0]-field(P,S,x-e,y,z,det,o)[0]
    b = field(P,S,x,y+e,z,det,o)[0]-field(P,S,x,y-e,z,det,o)[0]
    c = field(P,S,x,y,z+e,det,o)[0]-field(P,S,x,y,z-e,det,o)[0]
    l = math.sqrt(a*a+b*b+c*c)+1e-12
    return a/l,b/l,c/l

@njit(parallel=True, cache=True)
def raster(uv, F, size):
    """テクセルごとの三角形番号と重心座標"""
    idx = np.full((size,size), -1, np.int64); B = np.zeros((size,size,3), np.float32)
    for t in range(F.shape[0]):
        a,b,c = uv[F[t,0]]*size,uv[F[t,1]]*size,uv[F[t,2]]*size
        x0,x1 = int(max(0,min(a[0],b[0],c[0])-1.5)),int(min(size-1,max(a[0],b[0],c[0])+1.5))
        y0,y1 = int(max(0,min(a[1],b[1],c[1])-1.5)),int(min(size-1,max(a[1],b[1],c[1])+1.5))
        D = (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(D) < 1e-9: continue
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px,py = x+.5,y+.5
                w1 = ((px-a[0])*(c[1]-a[1])-(c[0]-a[0])*(py-a[1]))/D
                w2 = ((b[0]-a[0])*(py-a[1])-(px-a[0])*(b[1]-a[1]))/D
                w0 = 1-w1-w2; m = min(w0,w1,w2)
                if m >= -.0: idx[y,x]=t; B[y,x,0]=w0;B[y,x,1]=w1;B[y,x,2]=w2
                elif idx[y,x] < 0 and m > -.6:
                    w0=max(w0,0.);w1=max(w1,0.);w2=max(w2,0.);s=w0+w1+w2
                    idx[y,x]=t; B[y,x,0]=w0/s;B[y,x,1]=w1/s;B[y,x,2]=w2/s
    return idx,B

@njit(cache=True, fastmath=True)
def seg(px,py,ax,ay,bx,by):
    dx,dy=bx-ax,by-ay; t=min(1.,max(0.,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy+1e-12))); return math.sqrt((px-ax-dx*t)**2+(py-ay-dy*t)**2)
@njit(cache=True, fastmath=True)
def decor(k,g,x,y,z,nz):
    """手の甲の紋様。正=光る 負=墨"""
    if nz < .15 and k in (1,2): return 0.
    px,py=x+.002,y-.055; r=math.sqrt(px*px+py*py); w=.0011; L=lambda d:1-sst(w*.5,w*1.3,d)
    if k==1 and g==2:   # 炎の輪: 二重円・三つ巴の炎
        v=max(L(abs(r-.0235)),L(abs(r-.0200)))
        for i in range(3):
            a=i*2.0944+1.5708; b=a+2.0944
            v=max(v,L(seg(px,py,math.cos(a)*.0195,math.sin(a)*.0195,math.cos(b)*.0195,math.sin(b)*.0195)))
            pass
        w2=.0062*max(0.,1-max(0.,py+.004)/.0145)**.8; bx=px-.0016*math.sin((py+.004)*330)*(py>-.004)   # 中央の炎
        if (py>-.004 and py<.0105 and abs(bx)<w2) or (px*px+(py+.004)**2)<.0062**2: v=1.
        if (px*px+(py+.0050)**2)<.0026**2: v=0.
        return v
    if k==2 and g==0:   # 花の紋
        v=0.
        for i in range(5):
            a=i*1.2566+1.5708; v=max(v,L(abs(math.sqrt((px-math.cos(a)*.0085)**2+(py-math.sin(a)*.0085)**2)-.0072)))
        return max(v,L(abs(r-.0205)))*.9
    if k==3 and g==0:   # 墨の縄目
        v=0.
        for yy in (-.012,-.004): v=max(v,1-sst(.0010,.0020,abs(y-yy-.0012*math.sin(x*260+z*200))))
        for i in range(4):
            v=max(v,(1-sst(.0009,.0018,seg(px,py,-.024+i*.016,.030,-.012+i*.008,-.050)))*(nz>.1))
        return -v*.85
    return 0.

@njit(parallel=True, cache=True, fastmath=True)
def shade(P0, S, V, N, T, F, idx, B, blood, scale, deco):
    H,W = idx.shape
    alb = np.zeros((H,W,3),np.float32); nor = np.zeros((H,W,3),np.float32); orm = np.zeros((H,W,3),np.float32); emi = np.zeros((H,W,3),np.float32)
    nor[:,:,2] = 1
    for j in prange(H):
        o = np.empty(G)
        for i in range(W):
            t = idx[j,i]
            if t < 0: continue
            p = np.zeros(3); n = np.zeros(3); tg = np.zeros(4)
            for q in range(3):
                v = F[t,q]
                for c in range(3): p[c]+=B[j,i,q]*V[v,c]; n[c]+=B[j,i,q]*N[v,c]
                for c in range(4): tg[c]+=B[j,i,q]*T[v,c]
            n /= math.sqrt((n**2).sum())+1e-9
            x,y,z = p
            # 近くの部品だけに絞る(近・中・全部の三段)
            dq = np.empty(P0.shape[0])
            for q in range(P0.shape[0]): dq[q] = prim(P0[q],x,y,z)
            P = P0[dq < .07*scale+P0[:,9]]; Pm = P0[dq < .16*scale+P0[:,9]]   # なじませ幅(k)より狭く絞ると、つなぎ目の色が狂う
            for _ in range(4):
                d,_g = field(P,S,x,y,z,False,o); d = min(.02,max(-.02,d)); x-=n[0]*d; y-=n[1]*d; z-=n[2]*d
            _,g = field(P,S,x,y,z,True,o)
            a,b,c = grad(P,S,x,y,z,.0011*scale,True,o)
            # 接空間へ
            td = tg[0]*n[0]+tg[1]*n[1]+tg[2]*n[2]
            tx,ty,tz = tg[0]-n[0]*td,tg[1]-n[1]*td,tg[2]-n[2]*td; l=math.sqrt(tx*tx+ty*ty+tz*tz)+1e-9; tx/=l;ty/=l;tz/=l
            s = 1. if tg[3] >= 0 else -1.
            bx,by,bz = (n[1]*tz-n[2]*ty)*s,(n[2]*tx-n[0]*tz)*s,(n[0]*ty-n[1]*tx)*s
            nx,ny,nz = a*tx+b*ty+c*tz,a*bx+b*by+c*bz,max(.12,a*n[0]+b*n[1]+c*n[2])
            l = math.sqrt(nx*nx+ny*ny+nz*nz); nor[j,i,0]=nx/l;nor[j,i,1]=ny/l;nor[j,i,2]=nz/l
            # AO と 曲率
            ao = 0.; w = 1.; r = .012*scale
            for q in range(6):
                dd,_ = field(P if q < 2 else (Pm if q < 4 else P0),S,x+a*r,y+b*r,z+c*r,False,o); ao += w*max(0.,r-dd)/r; w*=.72; r*=1.75
            ao = max(.12, 1-ao*.42)
            e = .006*scale
            cur = (field(P,S,x+a*e,y+b*e,z+c*e,True,o)[0]-e) + (field(P,S,x-a*e,y-b*e,z-c*e,True,o)[0]+e)
            cur = min(1.,max(-1.,cur/e*2.2))
            K=S[1,13]; lx,ly,lz=x,y,z; x*=K; y*=K; z*=K
            m = fbm(x*7+g*9,y*7,z*7,4); m2 = fbm(x*45,y*45,z*45,3)
            col = np.empty(3); rough = S[g,6]; met = S[g,7]
            u = min(1.,max(0.,(m-.5)*2.2+.5))
            clean = g == 0 and S[0,13] > .5
            if clean: u = .5+(u-.5)*.30
            for q in range(3): col[q] = S[g,q]+(S[g,3+q]-S[g,q])*u
            col *= .95+.10*m2 if clean else .78+.44*m2
            if clean:      # 血色: 節・指先は赤く、くぼみは暗く
                rd = max(0.,cur)*.35; col[0]*=1+.10*rd; col[1]*=1-.22*rd; col[2]*=1-.20*rd
            if g == 0 and S[0,13] < .5:
                v = 1-sst(0.,.08,cell(x*7+3,y*5,z*7)); bl = sst(.56,.72,fbm(x*5+9,y*5,z*5,4))
                col[0] += (.10-col[0])*v*.5; col[1] += (.07-col[1])*v*.55; col[2] += (.16-col[2])*v*.4
                col[0] += (.30-col[0])*bl*.5; col[1] += (.09-col[1])*bl*.5; col[2] += (.13-col[2])*bl*.5
                rough -= .12*bl
            if g == 4:
                rust = (1-.9*S[0,13])*sst(.5,.68,fbm(x*11,y*11,z*11,4)); ed = max(0.,cur)
                col[0] += (.24-col[0])*rust*.75; col[1] += (.10-col[1])*rust*.75; col[2] += (.045-col[2])*rust*.75
                met *= 1-.8*rust; rough += .25*rust
                col += (np.array([.55,.52,.46])-col)*ed*.55*(1-rust)
            elif g != 6 and not clean: col *= 1+.45*max(0.,cur)
            col *= 1-(.28 if clean else .5)*max(0.,-cur)
            dirt = S[g,12]*sst(.42,.75,fbm(x*3,y*3+2,z*3,4)+max(0.,.35-y/scale)*.5*(K<2))
            col += (np.array([.05,.04,.03])-col)*dirt
            # 血: blood = [量, x,y,z,半径] の列
            bb = 0.
            for q in range(blood.shape[0]):
                dd = math.sqrt((x-blood[q,1])**2+((y-blood[q,2])*.55)**2+(z-blood[q,3])**2)/blood[q,4]
                bb = max(bb, blood[q,0]*sst(.22,.62,(1-dd)*.9+ (fbm(x*17,y*8,z*17,4)-.5)*1.7))
            if g != 6:
                col += (np.array([.085,.007,.008])*(.5+.9*m2)-col)*bb*.86; rough += (.40-rough)*bb*.7
            x,y,z=lx,ly,lz
            dc = decor(deco,g,x,y,z,c) if deco else 0.
            if dc != 0:
                if dc < 0:
                    for q in range(3): col[q] += (.006-col[q])*min(1.,-dc)
                else:
                    for q in range(3): col[q] += (S[6,3+q]*.35-col[q])*dc; emi[j,i,q] = S[6,3+q]*dc
            if S[g,8] > 0:
                for q in range(3): emi[j,i,q] = S[g,3+q]*S[g,8]
            for q in range(3): alb[j,i,q] = max(0.,col[q])*(.45+.55*ao)
            orm[j,i,0]=ao; orm[j,i,1]=min(1.,max(.05,rough+(m2-.5)*.22)); orm[j,i,2]=met
    return alb,nor,orm,emi

def normals_tangents(V,F,uv,P,S,scale):
    @njit(parallel=True)
    def nn(P,S,V,e):
        N=np.empty_like(V)
        for i in prange(len(V)):
            o=np.empty(G); a=grad(P,S,V[i,0],V[i,1],V[i,2],e,False,o); N[i,0]=a[0];N[i,1]=a[1];N[i,2]=a[2]
        return N
    N = nn(P,S,V,.006*scale)
    a,b,c = V[F[:,0]],V[F[:,1]],V[F[:,2]]; ua,ub,uc = uv[F[:,0]],uv[F[:,1]],uv[F[:,2]]
    e1,e2 = b-a,c-a; d1,d2 = ub-ua,uc-ua; r = d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]; r = np.where(abs(r)<1e-12,1e-12,r)[:,None]
    t = (e1*d2[:,1:2]-e2*d1[:,1:2])/r; bt = (e2*d1[:,0:1]-e1*d2[:,0:1])/r
    T = np.zeros_like(V); Bt = np.zeros_like(V)
    for q in range(3): np.add.at(T,F[:,q],t); np.add.at(Bt,F[:,q],bt)
    T -= N*(T*N).sum(1,keepdims=True); T /= np.linalg.norm(T,axis=1,keepdims=True)+1e-12
    w = np.where((np.cross(N,T)*Bt).sum(1)<0,-1.,1.)
    return N, np.c_[T,w]

@njit(parallel=True, cache=True)
def bone_dist(P, V, nb):
    D = np.full((len(V),nb), 9.)
    for i in prange(len(V)):
        for j in range(P.shape[0]):
            if P[j,12]==0:
                b=int(P[j,11]); d=prim(P[j],V[i,0],V[i,1],V[i,2])
                if d<D[i,b]: D[i,b]=d
    return D

def weights(P, V, parents, soft, F=None, smooth=5):
    """一番近い骨と、その親子だけで重みを作る(左右の脚や腕と胴が混ざらない)"""
    nb=len(parents); D=bone_dist(P,V,nb); main=D.argmin(1)
    adj=np.eye(nb,dtype=bool)
    for i,p in enumerate(parents):
        if p>=0: adj[i,p]=adj[p,i]=True
    W=np.exp(-np.maximum(D-D.min(1,keepdims=True),0)/soft)*adj[main]; W/=W.sum(1,keepdims=True)
    if F is not None:   # 面でつながる隣と平均し、脇や股の引きつれを抑える
        from scipy.sparse import coo_matrix
        _,wi=np.unique(np.round(V,5),axis=0,return_inverse=True); wi=wi.ravel(); n=wi.max()+1; f=wi[F]
        e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; e=np.r_[e,e[:,::-1]]; A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)).tocsr(); A.data[:]=1
        w=np.zeros((n,nb)); w[wi]=W; dg=np.asarray(A.sum(1))+1e-9
        for _ in range(smooth): w=.4*w+.6*(A@w)/dg
        W=w[wi]
    J=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,J,1); w[w<.02]=0; w/=w.sum(1,keepdims=True)
    J=np.where(w>0,J,0)
    return J.astype(np.uint8), w.astype(np.float32)

def srgb(a): a=np.clip(a,0,1); return np.where(a<=.0031308,a*12.92,1.055*a**(1/2.4)-.055)

def build(shape, S, h, tris, tex, blood=(), parents=None, soft=.03, scale=1., pad=.05, ss=2, smooth=5, deco=0):
    P = shape.arr(); S = np.array(S,float); blood = np.array(blood,float).reshape(-1,5)
    ext = np.where(P[:,0:1]==0, np.maximum(P[:,7:8],P[:,8:9]), 0)
    lo = np.full(3,9.); hi = -lo
    for q in P:
        if q[12]: continue
        if q[0]==0: a=np.minimum(q[1:4]-q[7],q[4:7]-q[8]); b=np.maximum(q[1:4]+q[7],q[4:7]+q[8])
        elif q[0]==3: m=max(q[7],q[8],q[13],q[14])*(1+1.4*q[17])+q[15]; a=np.minimum(q[1:4],q[4:7])-[m,q[15],m]; b=np.maximum(q[1:4],q[4:7])+[m,q[15],m]
        else: r=np.abs(q[13:22].reshape(3,3).T)@q[4:7]; a=q[1:4]-r; b=q[1:4]+r
        lo=np.minimum(lo,a); hi=np.maximum(hi,b)
    lo-=pad*scale; hi+=pad*scale; n=np.ceil((hi-lo)/h).astype(np.int64)+1
    vol = grid(P,S,lo,n,h)
    V,F,_,_ = marching_cubes(vol,0.); V=V*h+lo; F=F[:,::-1]
    # 小さな破片を落とす
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    c=connected_components(coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(V),)*2))[1]
    cnt=np.bincount(c); keep=cnt[c]>max(60,cnt.max()*.002); F=F[keep[F[:,0]]]
    V,F = fast_simplification.simplify(V.astype(np.float32),F.astype(np.int32),target_count=tris,agg=3)
    # 面の向きを外へ
    a,b,cc=V[F[:,0]],V[F[:,1]],V[F[:,2]]
    if (np.einsum('ij,ij->i',a,np.cross(b,cc)).sum())<0: F=F[:,::-1]
    at=xatlas.Atlas(); at.add_mesh(V,F.astype(np.uint32)); po=xatlas.PackOptions(); po.padding=4; po.resolution=tex; at.generate(pack_options=po)
    vm,F,uv=at[0]; V=V[vm].astype(np.float64); F=F.astype(np.int64); uv=uv.astype(np.float64)
    N,T=normals_tangents(V,F,uv,P,S,scale)
    idx,B=raster(uv,F,tex*ss)
    alb,nor,orm,emi=shade(P,S,V,N,T,F,idx,B,blood,scale,deco)
    def down(a): return a.reshape(tex,ss,tex,ss,-1).mean((1,3)) if ss>1 else a
    alb,nor,orm,emi=map(down,(alb,nor,orm,emi)); nor/=np.linalg.norm(nor,axis=2,keepdims=True)+1e-9
    print(f'  {len(F)} tris, {len(V)} verts, 充填 {(idx>=0).mean():.0%}')
    m=dict(V=V,N=N,T=T,uv=uv,F=F,alb=srgb(alb),nor=nor*.5+.5,orm=orm,emi=srgb(emi))
    if parents is not None: m['J'],m['W']=weights(P,V,parents,soft,F,smooth)
    return m

# ---------- GLB ----------
class GLB:
    def __init__(s):
        s.bin=bytearray(); s.j=dict(asset=dict(version='2.0',generator='zombie_shooting/tools/models'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],textures=[],images=[],samplers=[dict(magFilter=9729,minFilter=9987)],accessors=[],bufferViews=[],skins=[],animations=[],extensionsUsed=['EXT_texture_webp'])
    def view(s,b,target=None):
        while len(s.bin)%4: s.bin.append(0)
        v=dict(buffer=0,byteOffset=len(s.bin),byteLength=len(b)); s.bin+=b
        if target: v['target']=target
        s.j['bufferViews'].append(v); return len(s.j['bufferViews'])-1
    def acc(s,a,typ,target=None,norm=False,mm=False):
        ct={'f':5126,'u1':5121,'i2':5122,'u2':5123,'u4':5125}[{np.dtype('f4'):'f',np.dtype('u1'):'u1',np.dtype('i2'):'i2',np.dtype('u2'):'u2',np.dtype('u4'):'u4'}[a.dtype]]
        d=dict(bufferView=s.view(a.tobytes(),target),componentType=ct,count=len(a),type=typ)
        if norm: d['normalized']=True
        if mm: d['min']=np.atleast_1d(a.min(0)).astype(float).tolist(); d['max']=np.atleast_1d(a.max(0)).astype(float).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors'])-1
    def tex(s,img,q=86,size=None):
        im=Image.fromarray((np.clip(img,0,1)*255+.5).astype(np.uint8))
        if size: im=im.resize((size,size),Image.LANCZOS)
        b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6)
        s.j['images'].append(dict(bufferView=s.view(b.getvalue()),mimeType='image/webp'))
        s.j['textures'].append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=len(s.j['images'])-1)))); return len(s.j['textures'])-1
    def material(s,m,name,emissive=1.,small=2):
        n=m['alb'].shape[0]; t=lambda i:dict(index=i)
        d=dict(name=name,pbrMetallicRoughness=dict(baseColorTexture=t(s.tex(m['alb'],84)),metallicRoughnessTexture=t(s.tex(m['orm'],78,n//small)),metallicFactor=1,roughnessFactor=1),normalTexture=t(s.tex(m['nor'],88)))
        d['occlusionTexture']=d['pbrMetallicRoughness']['metallicRoughnessTexture']
        if m['emi'].max()>0: d['emissiveTexture']=t(s.tex(m['emi'],80,n//small)); d['emissiveFactor']=[1,1,1]
        s.j['materials'].append(d); return len(s.j['materials'])-1
    def mesh(s,m,name,mat):
        a=dict(POSITION=s.acc(m['V'].astype('f4'),'VEC3',34962,mm=True),NORMAL=s.acc(m['N'].astype('f4'),'VEC3',34962),TANGENT=s.acc(m['T'].astype('f4'),'VEC4',34962),TEXCOORD_0=s.acc(m['uv'].astype('f4'),'VEC2',34962))
        if 'J' in m: a['JOINTS_0']=s.acc(m['J'],'VEC4',34962); a['WEIGHTS_0']=s.acc(m['W'],'VEC4',34962)
        F=m['F'].astype('u2' if len(m['V'])<65536 else 'u4').ravel()
        s.j['meshes'].append(dict(name=name,primitives=[dict(attributes=a,indices=s.acc(F,'SCALAR',34963),material=mat)])); return len(s.j['meshes'])-1
    def node(s,**k): s.j['nodes'].append(k); return len(s.j['nodes'])-1
    def rig(s,names,parents,heads):
        """骨は回転なし(すべて世界軸)。返り値は骨 node 番号"""
        ids=[]
        for i,(n,p) in enumerate(zip(names,parents)):
            t=heads[i]-(heads[p] if p>=0 else 0); ids.append(s.node(name=n,translation=[float(v) for v in t]))
        for i,p in enumerate(parents):
            if p>=0: s.j['nodes'][ids[p]].setdefault('children',[]).append(ids[i])
        ib=np.tile(np.eye(4,dtype='f4'),(len(names),1,1)); ib[:,:3,3]=-np.array(heads); 
        s.j['skins'].append(dict(joints=ids,skeleton=ids[0],inverseBindMatrices=s.acc(ib.transpose(0,2,1).reshape(-1,16).astype('f4'),'MAT4'))); return ids
    def anim(s,name,times,ids,quats,rootpos=None):
        """quats: [コマ, 骨, xyzw]"""
        t=s.acc(np.array(times,'f4'),'SCALAR',mm=True); ch=[]; sm=[]
        def add(node,path,arr,typ):
            nrm=path=='rotation'; a=(np.round(arr*32767).astype('i2') if nrm else arr.astype('f4'))
            sm.append(dict(input=t,output=s.acc(a,typ,norm=nrm),interpolation='LINEAR')); ch.append(dict(sampler=len(sm)-1,target=dict(node=node,path=path)))
        for b,i in enumerate(ids):
            q=quats[:,b]
            if np.abs(q-q[:1]).max()<1e-4 and abs(abs(q[0,3])-1)<1e-4: continue
            q=q.copy()
            for f in range(1,len(q)):
                if (q[f]*q[f-1]).sum()<0: q[f]*=-1
            add(i,'rotation',q,'VEC4')
        if rootpos is not None: add(ids[0],'translation',rootpos,'VEC3')
        s.j['animations'].append(dict(name=name,samplers=sm,channels=ch))
    def save(s,path):
        for k in [k for k,v in s.j.items() if v==[]]: del s.j[k]
        while len(s.bin)%4: s.bin.append(0)
        s.j['buffers']=[dict(byteLength=len(s.bin))]; js=json.dumps(s.j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
        with open(path,'wb') as f:
            f.write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(s.bin))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(s.bin),b'BIN\0')+s.bin)
        print(f'  {path.split("/")[-1]} {(28+len(js)+len(s.bin))/1024:.0f} KB')
