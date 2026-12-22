// 粒子。1回の描画で全種類を描く。乗算済みアルファなので、光る粒も煙も並べ替えずに混ぜられる
import * as THREE from 'three';
import { noise } from './models.js';
export const P = { GLOW: 0, FLAME: 1, SMOKE: 2, SPARK: 3, RING: 4, PETAL: 5, INK: 6, PAPER: 7, STAR: 8, SHARD: 9 };
const _c = new THREE.Color();
export class Particles {
  constructor(scene, max = 3600) {
    this.max = max; this.n = 0; this.cap = max; this.a = Array.from({ length: max }, () => ({})); const g = this.g = new THREE.InstancedBufferGeometry(); g.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    const add = (n, k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b.array; }; this.p = add('aP', 4); this.v = add('aV', 4); this.c = add('aC', 4); this.k = add('aK', 4); g.instanceCount = 0;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true, uniforms: { uNoise: { value: noise() }, uFog: { value: new THREE.Color() }, uFd: { value: .03 } },
      vertexShader: `attribute vec4 aP,aV,aC,aK; varying vec2 vU; varying vec4 vC; varying vec4 vK; varying float vZ;
        void main(){ vU=position.xy; vC=aC; vK=aK; vec4 c=viewMatrix*vec4(aP.xyz,1.); vec2 q=position.xy; float s=aP.w; vec3 vv=mat3(viewMatrix)*aV.xyz; float sp=length(vv.xy); if(aV.w>0.&&sp>1e-3){ vec2 d=vv.xy/sp; q=d*q.y*(s+sp*aV.w)+vec2(d.y,-d.x)*q.x*s; } else { float a=aK.y,co=cos(a),si=sin(a); q=mat2(co,si,-si,co)*q*s; if(aK.x>4.5&&aK.x<7.5&&aK.x!=6.) q.x*=.25+.75*abs(cos(aK.z*6.+a*2.3)); } c.xy+=q; vZ=-c.z; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC,vK; varying float vZ; uniform sampler2D uNoise; uniform vec3 uFog; uniform float uFd; float n(vec2 p){ return texture2D(uNoise,p).r; }
        void main(){ int k=int(vK.x+.5); float l=vK.z, sd=vK.w, r=length(vU), a=0.; vec3 c=vC.rgb; float add=1.;
          if(k==0){ a=pow(max(0.,1.-r),2.2); }
          else if(k==1){ vec2 q=vU; float w=n(q*.22+vec2(sd,-l*.45+sd))-.5; q.x+=w*.75*(q.y*.5+.7); float d=length(vec2(q.x*1.5,q.y*.92+.14))+ (n(q*.35+vec2(sd*3.,-l*.6))-.5)*1.05*(.35+l); a=smoothstep(.88,.18,d+l*.55); c=mix(c,c*c*.55+vec3(.22,.0,.0),smoothstep(.15,.8,d+l*.4)); c+=vec3(1.,.62,.24)*smoothstep(.40,.0,d+l*.8)*.9; add=1.-.35*l; }
          else if(k==2){ vec2 q=vU; float w=n(q*.18+vec2(sd,sd*1.7-l*.09)),w2=n(q*.5+vec2(-sd,l*.12)); float d=r+(w-.5)*.95+(w2-.5)*.35; a=smoothstep(.92,.15,d)*.62; c*=.62+.6*w; add=0.; }
          else if(k==3){ a=smoothstep(1.,.1,abs(vU.x))*smoothstep(1.,.2,abs(vU.y)); a*=a; c+=vec3(1.)*pow(a,3.)*.5; }
          else if(k==4){ float d=abs(r-.80); a=smoothstep(.16,.0,d)*(.45+.9*n(vU*.3+sd)); }
          else if(k==5){ vec2 q=vU; q.y+=.12; float d=length(vec2(q.x*(1.5-q.y*.45),q.y*.95)); float nt=smoothstep(.0,.30,length(vec2(q.x*2.4,q.y-1.02))); a=smoothstep(.86,.78,d)*nt; c*=.72+.45*smoothstep(-.8,.7,q.y); add=.25; }
          else if(k==6){ float an=atan(vU.y,vU.x); float e=.52+.42*(n(vec2(an*.16+sd,sd))-.35)+.10*sin(an*7.+sd*40.)*n(vec2(sd,an)); a=smoothstep(e,e-.10,r); vec2 q=vU*3.+sd*9.; add=0.; }
          else if(k==7){ vec2 q=abs(vU); a=step(q.x,.42)*step(q.y,.95); float m=step(abs(vU.x),.07)*step(q.y,.7)+step(abs(q.y-.35),.05)*step(q.x,.26); c=mix(c,vec3(.55,.02,.02)*1.4,clamp(m,0.,1.)*.9); add=.15; }
          else if(k==8){ float s=max(0.,1.-abs(vU.x)*8.*(.25+abs(vU.y)))*max(0.,1.-abs(vU.y))+max(0.,1.-abs(vU.y)*8.*(.25+abs(vU.x)))*max(0.,1.-abs(vU.x)); a=clamp(s+pow(max(0.,1.-r*2.2),2.),0.,1.); }
          else { vec2 q=vU; float e=max(abs(q.x)*1.3+q.y*.35,abs(q.y)*.9-q.x*.3); a=smoothstep(.78,.70,e); c*=.55+.9*step(0.,q.x*.7+q.y); add=.35; }
          a*=vC.a; if(a<.003) discard; float f=exp(-uFd*uFd*vZ*vZ); a*=smoothstep(.12,.7,vZ); c=mix(uFog*(1.-add),c,f); gl_FragColor=vec4(c*a,a*(1.-add)); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
  }
  /** o: {k,x,y,z,vx,vy,vz,s0,s1,life,c(色),e(明るさ),a,g(重力),d(抵抗),st(伸び),r,vr,fl(床で止まる),tw(渦)} */
  add(o) {
    if (this.n >= this.cap) { if (Math.random() < .6) return; this.a[(Math.random() * this.n) | 0].t = 1e9; return; } const q = this.a[this.n++];
    q.k = o.k || 0; q.x = o.x; q.y = o.y; q.z = o.z; q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0; q.s0 = o.s0 ?? .1; q.s1 = o.s1 ?? q.s0; q.life = o.life || 1; q.t = o.delay ? -o.delay : 0; _c.set(o.c ?? 0xffffff); const e = o.e ?? 1; q.r = _c.r * e; q.g = _c.g * e; q.b = _c.b * e; if (o.c2 !== undefined) { _c.set(o.c2); q.r2 = _c.r * e; q.g2 = _c.g * e; q.b2 = _c.b * e; q.h = 1; } else q.h = 0; q.a = o.a ?? 1; q.gr = o.g || 0; q.d = o.d || 0; q.st = o.st || 0; q.ro = o.r ?? Math.random() * 6.28; q.vr = o.vr || 0; q.sd = Math.random(); q.fl = o.fl || 0; q.tw = o.tw || 0; q.in = o.in ?? .08;
  }
  burst(n, f) { n = Math.round(n * (this.cap / this.max)); for (let i = 0; i < n; i++) this.add(f(i / n, i)); }
  update(dt, fog) {
    let w = 0; const { p, v, c, k, a } = this;
    for (let i = 0; i < this.n; i++) {
      const q = a[i]; q.t += dt; if (q.t >= q.life) continue; if (q.t > 0) { const dr = Math.exp(-q.d * dt); q.vx *= dr; q.vy = q.vy * dr - q.gr * dt; q.vz *= dr; if (q.tw) { q.vx += Math.sin(q.t * 3 + q.sd * 20) * q.tw * dt; q.vz += Math.cos(q.t * 2.6 + q.sd * 31) * q.tw * dt; } q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.ro += q.vr * dt; if (q.fl && q.y < .03) { q.y = .03; q.vx *= .5; q.vz *= .5; q.vy = q.fl > 1 ? Math.abs(q.vy) * .35 : 0; } }
      if (w !== i) { a[i] = a[w]; a[w] = q; } const l = Math.max(0, q.t / q.life), j = w * 4, al = q.t < 0 ? 0 : q.a * Math.min(1, l / q.in) * (1 - l) ** .7;
      p[j] = q.x; p[j + 1] = q.y; p[j + 2] = q.z; p[j + 3] = q.s0 + (q.s1 - q.s0) * (1 - (1 - l) ** 2); v[j] = q.vx; v[j + 1] = q.vy; v[j + 2] = q.vz; v[j + 3] = q.st; const m = q.h ? l : 0; c[j] = q.r + (q.h ? (q.r2 - q.r) * m : 0); c[j + 1] = q.g + (q.h ? (q.g2 - q.g) * m : 0); c[j + 2] = q.b + (q.h ? (q.b2 - q.b) * m : 0); c[j + 3] = al; k[j] = q.k; k[j + 1] = q.ro; k[j + 2] = l; k[j + 3] = q.sd; w++;
    }
    this.n = w; this.g.instanceCount = w; for (const n of ['aP', 'aV', 'aC', 'aK']) { const b = this.g.attributes[n]; b.clearUpdateRanges(); b.addUpdateRange(0, w * 4); b.needsUpdate = true; } if (fog) { this.m.uniforms.uFog.value.copy(fog.color); this.m.uniforms.uFd.value = fog.density; }
  }
  clear() { this.n = 0; }
}
