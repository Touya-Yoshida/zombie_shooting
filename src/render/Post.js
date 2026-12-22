// 仕上げ: にじみ・衝撃の歪み・色ずれ・時止め・色調・粒子。1回の合成にまとめて軽くする
import * as THREE from 'three';
const VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const pass = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false });
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(tri, null); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.waves = []; this.samples = 4; this.hurt = 0; this.stop = 0; this.aber = 0; this.flash = 0; this.reduced = false; this.levels = 5;
    this.down = pass('varying vec2 vU; uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=texture2D(t,vU).rgb*4.; c+=texture2D(t,vU+px*vec2(1,1)).rgb+texture2D(t,vU+px*vec2(-1,1)).rgb+texture2D(t,vU+px*vec2(1,-1)).rgb+texture2D(t,vU+px*vec2(-1,-1)).rgb; c/=8.; c=min(c,vec3(6.)); if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th+.9,l); } gl_FragColor=vec4(c,1.); }', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = pass('varying vec2 vU; uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=vec3(0.); c+=texture2D(t,vU+px*vec2(-1,0)).rgb+texture2D(t,vU+px*vec2(1,0)).rgb+texture2D(t,vU+px*vec2(0,1)).rgb+texture2D(t,vU+px*vec2(0,-1)).rgb; c*=2.; c+=texture2D(t,vU+px).rgb+texture2D(t,vU-px).rgb+texture2D(t,vU+px*vec2(1,-1)).rgb+texture2D(t,vU+px*vec2(-1,1)).rgb; gl_FragColor=vec4(texture2D(b,vU).rgb+c/12.*.86,1.); }', { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.U = { t: { value: null }, b: { value: null }, a: { value: null }, asp: { value: 1 }, T: { value: 0 }, wv: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -1, 0)) }, hurt: { value: 0 }, stop: { value: 0 }, stR: { value: 0 }, ab: { value: 0 }, fl: { value: new THREE.Color(0) }, dawn: { value: 0 }, bloom: { value: .62 }, expo: { value: 1.24 }, focus: { value: 0 }, ink: { value: 0 } };
    this.final = pass(`varying vec2 vU; uniform sampler2D t,b,a; uniform float asp,T,hurt,stop,stR,ab,dawn,bloom,expo,focus,ink; uniform vec4 wv[4]; uniform vec3 fl;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      vec3 aces(vec3 x){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
      void main(){ vec2 uv=vU,c=(uv-.5)*vec2(asp,1.); float extra=0.;
        for(int i=0;i<4;i++){ if(wv[i].w<=0.) continue; vec2 d=(uv-wv[i].xy)*vec2(asp,1.); float l=length(d),w=.035+wv[i].z*.10,k=(l-wv[i].z)/w; float f=exp(-k*k)*wv[i].w; uv-=normalize(d+1e-5)/vec2(asp,1.)*f*.035*clamp(.3-k*1.4,-1.,1.); extra+=f; }
        float r2=dot(c,c); vec2 cd=(uv-.5)*(ab+extra*.010+.0012)*(.3+r2*2.2); vec3 col; col.r=texture2D(t,uv+cd).r; col.g=texture2D(t,uv).g; col.b=texture2D(t,uv-cd).b;
        if(focus>0.){ vec3 s=vec3(0.); for(int i=1;i<7;i++) s+=texture2D(t,.5+(uv-.5)*(1.-.028*float(i)*focus)).rgb; col=mix(col,s/6.,smoothstep(.05,.7,r2)*focus); }
        col+=texture2D(b,uv).rgb*bloom; col+=fl;
        // 光が画面を埋めたら瞳孔のように絞る。白飛びと強い点滅を防ぐ
        vec3 g5=texture2D(a,vec2(.5)).rgb+texture2D(a,vec2(.25,.5)).rgb+texture2D(a,vec2(.75,.5)).rgb+texture2D(a,vec2(.5,.25)).rgb+texture2D(a,vec2(.5,.75)).rgb; float gl=dot(g5,vec3(.05,.12,.03)); col*=expo/(1.+max(0.,gl-.05)*2.6);
        // 夜は青へ、夜明けは暖色へ
        float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(col,col*mix(vec3(.90,.98,1.16),vec3(1.08,1.0,.90),dawn),.75*smoothstep(1.2,.0,l)+.15); col=mix(vec3(l),col,1.10);
        if(stop>0.){ float R=length(c); float m=smoothstep(stR,stR-.06,R)*stop; float g=dot(col,vec3(.3,.6,.1)); vec3 q=mix(vec3(pow(g,.82))*vec3(.80,1.10,1.02),vec3(1.)-exp2(-vec3(g)*1.4),.25); col=mix(col,q,m*.88); col+=vec3(.3,1.,.75)*exp(-pow((R-stR)/.03,2.))*stop*(stR<1.4?1.:0.); }
        float v=smoothstep(1.35,.30,length(c*vec2(.80,1.))); col*=mix(.42,1.,v);
        if(hurt>0.){ float n=vn(vU*vec2(9.,6.))*.6+vn(vU*23.)*.4; float e=smoothstep(.36,.92,length(c*vec2(.72,1.05))+n*.22-.08); col=mix(col,vec3(.30,.010,.012)*(.6+n),e*hurt*.88); }
        col=aces(col); if(ink>0.){ float n=vn(vU*vec2(7.*asp,7.))*.55+vn(vU*vec2(26.*asp,26.))*.30+vn(vU*vec2(90.*asp,90.))*.15; float d=length(c)*.42+n*.62; col=mix(col,vec3(.043,.043,.055),smoothstep(1.12-ink*1.25,1.02-ink*1.25,1.-d)); }
        col=mix(col*12.92,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,col)); col+=(h(vU*vec2(1920.,1080.)+T)-.5)*.022; gl_FragColor=vec4(col,1.); }`, this.U);
  }
  setSize(w, h, ratio) {
    this.w = w; this.h = h; const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio)); this.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples }); this.mips = []; let a = W, b = H; for (let i = 0; i < this.levels; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push([new THREE.WebGLRenderTarget(a, b, o), new THREE.WebGLRenderTarget(a, b, o)]); } this.U.asp.value = w / h;
  }
  dispose() { this.main?.dispose(); this.mips?.flat().forEach((m) => m.dispose()); }
  wave(x, y, power = 1, speed = 1.3) { if (this.reduced) power *= .25; this.waves.push({ x, y, r: 0, p: power, s: speed }); if (this.waves.length > 4) this.waves.shift(); }
  _p(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, camera, dt) {
    const r = this.r, U = this.U; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera); let src = this.main.texture, sw = this.main.width, sh = this.main.height;
    const D = this.down.uniforms, P = this.up.uniforms; for (let i = 0; i < this.levels; i++) { D.t.value = src; D.px.value.set(1 / sw, 1 / sh); D.th.value = i ? 0 : .85; const m = this.mips[i][0]; this._p(this.down, m); src = m.texture; sw = m.width; sh = m.height; }
    for (let i = this.levels - 2; i >= 0; i--) { P.t.value = src; P.px.value.set(1 / sw, 1 / sh); P.b.value = this.mips[i][0].texture; const m = this.mips[i][1]; this._p(this.up, m); src = m.texture; sw = m.width; sh = m.height; }
    this.waves = this.waves.filter((w) => (w.r += w.s * dt) < 1.6); for (let i = 0; i < 4; i++) { const w = this.waves[i]; w ? U.wv.value[i].set(w.x, w.y, w.r, w.p * Math.max(0, 1 - w.r / 1.5) ** 1.5) : U.wv.value[i].set(0, 0, -1, 0); }
    this.aber *= Math.exp(-dt * 5); U.ab.value = this.reduced ? 0 : this.aber; U.hurt.value = this.hurt; U.stop.value = this.stop; U.T.value = (U.T.value + dt) % 10; U.t.value = this.main.texture; U.b.value = src; U.a.value = this.mips[this.levels - 1][0].texture; U.fl.value.multiplyScalar(Math.exp(-dt * 7)); this._p(this.final, null);
  }
}
