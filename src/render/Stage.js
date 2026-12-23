// 舞台: 夜の参道。空・月・霧・灯りを一つの進み具合 dawn (0=深夜 1=夜明け) で動かす
import * as THREE from 'three';
import { load, loadTexture, noise } from './models.js';
import { at, near, ground, BRIDGE, STAIR, TUNNEL, GRAVE, GATE, END } from '../game/Course.js';
const UP = new THREE.Vector3(0, 1, 0), m1 = new THREE.Matrix4(), C = (h) => new THREE.Color(h), V = (x, y, z) => new THREE.Vector3(x, y, z);
// 色の台本: 進みごとの [天頂, 地平, 光, 光の強さ, 環境, 霧, 霧の濃さ]
const SCRIPT = [
  [0, '#04060f', '#141d3a', '#8fb0ff', 2.3, '#33456f', '#0b1226', .026],
  [.32, '#080616', '#2a1c46', '#a3a0ff', 2.2, '#3a3a66', '#130f28', .028],
  [.62, '#0d1230', '#3a3a6c', '#a8b4ff', 2.0, '#454a78', '#1d1f42', .027],
  [.85, '#1d2b58', '#b0607a', '#ffb39a', 2.4, '#6a6590', '#5a3f5c', .024],
  [1, '#4a6aa8', '#ffb070', '#ffd2a0', 4.2, '#a08f9c', '#c98f74', .020]
].map(([t, ...a]) => [t, ...a.map((v) => typeof v === 'string' ? C(v) : v)]);
export class Stage {
  constructor(renderer) {
    this.renderer = renderer; this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x0b1226, .026); this.camera = new THREE.PerspectiveCamera(62, 1, .03, 260); this.camera.rotation.order = 'YXZ'; this.scene.add(this.camera);
    this.dawn = 0; this.blood = 0; this.t = 0; this.s = GATE; this.pose = at(GATE); this.world = new THREE.Group(); this.world.matrixAutoUpdate = false; this.scene.add(this.world); this.chunks = []; this.u = { uG: { value: this.world.matrix }, uGI: { value: new THREE.Matrix4() }, uT: { value: 0 }, uNoise: { value: noise() }, uWet: { value: .55 } };
    this.moon = new THREE.DirectionalLight(0x8fb0ff, 2.3); this.moon.position.set(-9, 17, -20); this.moon.target.position.set(0, 0, -7); this.moon.castShadow = true; const s = this.moon.shadow; s.mapSize.set(2048, 2048); s.camera.left = -13; s.camera.right = 13; s.camera.top = 13; s.camera.bottom = -13; s.camera.near = 1; s.camera.far = 60; s.bias = -.0006; s.normalBias = .03; this.scene.add(this.moon, this.moon.target);
    this.hemi = new THREE.HemisphereLight(0x33456f, 0x120e0c, 1.5); this.scene.add(this.hemi);
    this.fill = new THREE.DirectionalLight(0xe8c4a8, 1.7); this.fill.position.set(2, 4, 10); this.scene.add(this.fill);
    // 灯籠の光。近い四基だけ本物の光にする
    this.lamps = [0, 1, 2, 3].map((i) => { const l = new THREE.PointLight(0xff8a3c, 0, 12, 1.7); l.userData.k = i * 7.3; this.scene.add(l); return l; });
    // 題字の人物だけに当てる二灯
    this.key = new THREE.SpotLight(0xffc48c, 0, 9, .42, .7, 1.4); this.key.position.set(1.5, 2.5, -.7); this.rim = new THREE.SpotLight(0x86a6ff, 0, 9, .5, .6, 1.2); this.rim.position.set(-1.7, 2.9, -5.2); for (const l of [this.key, this.rim]) { l.target.position.set(-.1, 1.15, -3.1); this.scene.add(l, l.target); }
    this._sky(); this._ground();
  }
  _sky() {
    this.skyU = { uT: this.u.uT, uNoise: this.u.uNoise, uTop: { value: C(0) }, uHor: { value: C(0) }, uDawn: { value: 0 }, uBlood: { value: 0 }, uMoon: { value: V(-.105, .345, -.93).normalize() } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `
      varying vec3 vD; uniform float uT,uDawn,uBlood; uniform vec3 uTop,uHor,uMoon; uniform sampler2D uNoise;
      float n(vec2 p){ return texture2D(uNoise,p).r; } float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(uHor,uTop,pow(smoothstep(-.02,.62,d.y),.62));
        vec3 g=floor(d*210.); float s=h(g); vec3 f=fract(d*210.)-.5; float st=smoothstep(.9972,1.,s)*smoothstep(.45,.0,length(f))*(.6+.4*sin(uT*1.3+s*900.)); c+=st*vec3(.8,.9,1.2)*1.7*(1.-smoothstep(.5,.9,uDawn))*smoothstep(.03,.3,d.y);
        // 月
        float a=acos(clamp(dot(d,uMoon),-1.,1.)), R=.056; vec3 mc=mix(vec3(1.05,1.08,1.15),vec3(1.5,.32,.16),uBlood); vec3 q=d-uMoon; float cr=n(q.xy*3.1+.3)*.75+n(q.xy*9.)*.35; float vis=1.-smoothstep(.72,1.,uDawn)*.9;
        c+=mc*(.95+uBlood*.3)*smoothstep(R,R-.0025,a)*(.18+1.05*smoothstep(.28,.85,cr))*vis; c+=mc*(.030/(.03+a*a*9.))*.34*vis; c+=mc*.045*exp(-a*3.2)*vis;
        // 朝日は門の向こう
        vec3 sd=normalize(vec3(.05,.035+.05*uDawn,-1.)); float sa=max(dot(d,sd),0.); float dw=smoothstep(.62,1.,uDawn); c+=vec3(1.,.42,.16)*pow(sa,7.)*.95*dw+vec3(1.5,1.,.6)*pow(sa,260.)*2.4*dw*dw;
        // 流れる雲
        vec2 cp=d.xz/(d.y+.22); float w=n(cp*.055+vec2(uT*.0011,0.))*.62+n(cp*.16+vec2(uT*.0026,.4))*.38; float cl=smoothstep(.47,.80,w)*smoothstep(.0,.16,d.y)*(1.-smoothstep(.75,1.,d.y)*.5);
        float lit=pow(max(dot(d,uMoon),0.),5.)*vis; vec3 cc=mix(uTop*.55,uHor*1.05,.35)+mc*lit*.40+vec3(1.,.42,.22)*dw*(.12+.7*pow(sa,3.)); c=mix(c,cc,cl*.82);
        // 山の影
        float ax=atan(d.x,-d.z); float r1=.055+.055*n(vec2(ax*.35,.1))+.02*n(vec2(ax*1.8,.7)), r2=.02+.075*n(vec2(ax*.55+.4,.33))+.018*n(vec2(ax*4.,.2)); c=mix(c,mix(uHor*.55,uTop,.35),smoothstep(r1+.004,r1-.002,d.y)); c=mix(c,mix(uHor*.24,uTop*.6,.5),smoothstep(r2+.004,r2-.002,d.y));
        gl_FragColor=vec4(c,1.); }` });
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.scale.setScalar(120); o.frustumCulled = false; o.renderOrder = -10; this.scene.add(o); this.sky = o;
  }
  /** 遊び手を道の s へ立たせる。遊び手は原点のまま、世界を逆に動かす。返り値は前の「目の前」→今の「目の前」の変換 */
  travel(s) {
    const old = this.u.uGI.value.clone(), p = this.pose = at(s); this.s = s; this.world.matrix.makeRotationY(-p.a).multiply(m1.makeTranslation(-p.x, -p.y, -p.z)); this.world.matrixWorldNeedsUpdate = true; this.u.uGI.value.copy(this.world.matrix).invert(); this.sky.rotation.y = -p.a; if (this.mistU) this.mistU.uS.value = s;
    const fk = this.farK || 1; for (const c of this.chunks) { c.o.visible = c.s1 > s - 6 && c.s0 < s + c.far * fk; c.o.castShadow = c.cast && c.s0 < s + 24; } return m1.multiplyMatrices(this.world.matrix, old);
  }
  /** d メートル先の道が、目の前のどこに見えるか */
  ahead(d) { const p = at(this.s + d); return (this._ah ||= V()).set(p.x, p.y, p.z).applyMatrix4(this.world.matrix); }
  /** 目の前の座標での地面の高さ */
  height(x, z = 0) { const p = this.pose, c = Math.cos(p.a), q = Math.sin(p.a), n = near(p.x + x * c + z * q, p.z - x * q + z * c, this.s); return ground(n.s, n.lat, true) - p.y; }
  /** 三方向から投影した細かい凹凸と湿り気を既存の材質へ足す */
  detail(mat, { scale = .55, bump = .8, wet = 1, tint = .5, bend = false } = {}) {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNoise: this.u.uNoise, uWet: this.u.uWet, uG: this.u.uG, uGI: this.u.uGI });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform mat4 uGI; ${bend ? 'attribute float aBend;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend ? 'if(abs(aBend)>1e-4){ float k=aBend/8., th=-transformed.z*k, x0=transformed.x; transformed.x=-(1.-cos(th))/k+x0*cos(th); transformed.z=-sin(th)/k-x0*sin(th); }' : ''}`).replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wq=vec4(transformed,1.); vec3 wn=objectNormal;
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq; wn=mat3(instanceMatrix)*wn;
        #endif
        vWP=(uGI*modelMatrix*wq).xyz; vWN=normalize(mat3(uGI)*mat3(modelMatrix)*wn);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform sampler2D uNoise; uniform float uWet; uniform mat4 uG; float dCav;
        vec3 dTri(float k){ vec3 w=pow(abs(vWN),vec3(4.)); w/=w.x+w.y+w.z; vec3 a=texture2D(uNoise,vWP.zy*k).rgb,b=texture2D(uNoise,vWP.xz*k).rgb,c=texture2D(uNoise,vWP.xy*k).rgb; a.yz-=.5;b.yz-=.5;c.yz-=.5; dCav=a.r*w.x+b.r*w.y+c.r*w.z; return vec3(0.,a.z,a.y)*w.x+vec3(b.y,0.,b.z)*w.y+vec3(c.y,c.z,0.)*w.z; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 dN=dTri(${scale.toFixed(3)}); float c1=dCav; dN+=dTri(${(scale * 4.3).toFixed(3)})*.7; dCav=mix(c1,dCav,.45); diffuseColor.rgb*=mix(1.,.35+1.35*dCav,${tint.toFixed(2)});`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat wetK=uWet*${wet.toFixed(2)}*smoothstep(.25,.95,vWN.y)*smoothstep(.62,.36,c1); roughnessFactor=mix(roughnessFactor,.16,wetK); diffuseColor.rgb*=1.-.45*wetK;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal-(viewMatrix*uG*vec4(dN,0.)).xyz*${bump.toFixed(2)}*(1.-.8*wetK));`);
    }; mat.customProgramCacheKey = () => `detail${scale}${bump}${wet}${tint}${bend}`; return mat;
  }
  _ground() { // 道に沿って起伏する地面。道の高さ・池・石段はすべて Course の式から作る
    const W = 116, H = 300, cx = 14, cz = 78, nx = 92, nz = 236, g = new THREE.PlaneGeometry(W, H, nx, nz); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz); const p = g.attributes.position, col = new Float32Array(p.count * 3), a = C('#1c1a14'), b = C('#17181a'), d = C('#241c10'), t = C(0);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = near(x, z), k = Math.max(0, Math.abs(n.lat) - 3.6); p.setY(i, ground(n.s, n.lat) + Math.sin(x * 1.3 + z * .7) * Math.sin(z * .9) * .06 * Math.min(1, k)); t.copy(a).lerp(b, n.s > GRAVE[0] - 6 && n.s < GRAVE[1] + 4 ? 1 : 0).lerp(d, n.s > 122 && n.s < 178 ? 1 : 0); col.set([t.r, t.g, t.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, this.detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), { scale: .23, bump: 1.5, wet: .9, tint: .9 })); o.receiveShadow = true; this.world.add(o);
    // 橋の下の流れ
    const c = at((BRIDGE[0] + BRIDGE[1]) / 2), w = new THREE.Mesh(new THREE.PlaneGeometry(58, 17).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, uniforms: { uT: this.u.uT, uNoise: this.u.uNoise, uHor: this.skyU.uHor, uTop: this.skyU.uTop, uMoonC: { value: C('#a8bcff') }, uMoon: { value: V() }, uFog: { value: this.scene.fog.color }, uFd: { value: .026 } }, vertexShader: 'varying vec3 vW,vV; varying vec2 vU; varying float vZ; void main(){ vU=position.xz; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vV=cameraPosition-w.xyz; vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec3 vW,vV; varying vec2 vU; varying float vZ; uniform float uT,uFd; uniform sampler2D uNoise; uniform vec3 uHor,uTop,uMoonC,uMoon,uFog; void main(){ vec2 q=vU*.11; vec2 n=texture2D(uNoise,q+vec2(uT*.018,uT*.006)).gb+texture2D(uNoise,q*2.7-vec2(uT*.03,0.)).gb-1.; vec3 N=normalize(vec3(n.x*.55,1.,n.y*.55)),E=normalize(vV); float f=.06+.94*pow(1.-max(dot(N,E),0.),4.); vec3 r=reflect(-E,N); vec3 c=mix(vec3(.006,.010,.016),mix(uHor,uTop,smoothstep(0.,.7,r.y))*1.5,f); c+=uMoonC*pow(max(dot(r,uMoon),0.),90.)*2.2; c=mix(uFog,c,exp(-uFd*uFd*vZ*vZ)); gl_FragColor=vec4(c,.93); }' })); w.position.set(c.x, at(90).y - 1.12, c.z); w.rotation.y = c.a; this.world.add(w); this.water = w.material.uniforms;
  }
  async build() {
    const kit = await load('shrine'), leaf = await loadTexture('cedar.webp'); leaf.colorSpace = THREE.SRGBColorSpace; leaf.flipY = false; leaf.anisotropy = 4;
    const P = {}; kit.scene.children.forEach((o) => (P[o.name] = o)); const mats = new Map(); const wind = this.u.uT;
    const mat = (m, name) => {
      const key = m.name + (m.name === 'leaf' && name.startsWith('cedar') ? 'c' : m.name === 'leaf' && name.startsWith('bamboo') ? 'b' : name === 'path' ? 'p' : ''); if (mats.has(key)) return mats.get(key); let r;
      if (m.name === 'glow') { r = new THREE.MeshBasicMaterial({ color: C('#ff8a36').multiplyScalar(2.6), fog: true }); this.glow = r; }
      else if (m.name === 'leaf') {
        r = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide, map: name.startsWith('cedar') ? leaf : null, alphaTest: name.startsWith('cedar') ? .42 : 0 }); const amp = name.startsWith('cedar') ? '.035*position.y*.12' : name.startsWith('bamboo') ? '.0022*position.y*position.y' : '.05*position.y*3.';
        r.onBeforeCompile = (s) => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float ph=0.;\n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*1.7+instanceMatrix[3].z;\n#endif\nfloat w=sin(uT*1.1+ph+position.x*1.3)+.5*sin(uT*2.7+ph*2.+position.z*3.); transformed.xz+=w*${amp}; }`); }; r.customProgramCacheKey = () => 'leaf' + amp;
      } else { const o = { stone: { scale: .6, bump: 1.1, wet: 1, tint: .62 }, wood: { scale: .9, bump: .8, wet: .2, tint: .55 }, red: { scale: .5, bump: .55, wet: .3, tint: .55 }, roof: { scale: .5, bump: .8, wet: .8, tint: .5 }, rope: { scale: 2.2, bump: .8, wet: 0, tint: .4 }, paper: { scale: 1.5, bump: .3, wet: 0, tint: .3 } }[m.name]; r = this.detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: m.roughness, side: m.name === 'paper' ? THREE.DoubleSide : THREE.FrontSide }), { ...o, bend: name === 'path' }); }
      mats.set(key, r); return r;
    };
    // [横, 道のり, 回転, 大きさ, 地面からの高さ]。24m ごとに分けて、見える所だけ描く
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), at3 = (lat, s, y, flat) => { const p = at(s, lat); return V(p.x, (flat ? p.y : ground(s, lat)) + (y || 0), p.z); };
    const put = (name, list, { cast = true, far = 58, flat = false } = {}) => {
      const by = new Map(); for (const l of list) { const k = Math.floor(l[1] / 24); (by.get(k) || by.set(k, []).get(k)).push(l); }
      for (const L of by.values()) P[name].traverse((o) => {
        if (!o.isMesh) return; let g = o.geometry; if (name === 'path') { g = new THREE.BufferGeometry(); g.index = o.geometry.index; for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setAttribute('aBend', new THREE.InstancedBufferAttribute(new Float32Array(L.map((l) => l[5])), 1)); }
        const im = new THREE.InstancedMesh(g, mat(o.material, name), L.length); L.forEach(([x, z, r = 0, s = 1, y, , sz], i) => im.setMatrixAt(i, M.compose(at3(x, z, y, flat), q.setFromAxisAngle(up, r + at(z).a), V(s, s, sz || s)))); im.castShadow = cast && o.material.name !== 'glow'; im.receiveShadow = true; im.computeBoundingSphere(); if (name === 'path') im.boundingSphere.radius += 3; this.world.add(im); const S = L.map((l) => l[1]), e = name === 'gate' || name === 'bridge' ? 9 : 4; this.chunks.push({ o: im, cast: im.castShadow, s0: Math.min(...S) - e, s1: Math.max(...S) + e, far });
      });
    };
    const R = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)), sd = () => (R() < .5 ? -1 : 1), F = (z) => GATE - z, mid = (BRIDGE[0] + BRIDGE[1]) / 2, dry = (s, m = 8) => Math.abs(s - mid) > m, clear = (lat, s, m) => { const p = at(s, lat), n = near(p.x, p.z); return Math.abs(n.d) > m; }; // 曲がり角の内側で道へはみ出さない
    // 石畳: 曲がり角では一枚ずつ道なりに曲げる
    const tiles = []; for (const [a, b] of [[-22, BRIDGE[0]], [BRIDGE[1], STAIR[0]], [STAIR[1], GATE + 42.4]]) { const n = Math.round((b - a) / 8), l = (b - a) / n; for (let i = 0; i < n; i++) { const c = a + (i + .5) * l; tiles.push([0, c, 0, 1, 0, at(c + l / 2).a - at(c - l / 2).a, l / 8]); } } put('path', tiles, { cast: false, flat: true });
    put('bridge', [[0, mid, 0, 1, -at(mid).y + at(90).y]], { flat: true }); put('steps', [...seq(4, (i) => [0, STAIR[0] + .25 + i * 2.94, 0, 1, at(STAIR[0]).y - at(STAIR[0] + .25 + i * 2.94).y + i * 1.33 + .09]), [0, F(-42.6)]], { flat: true }); put('gate', [[0, F(-48.5), Math.PI, 1.25, 1.25]], { flat: true, far: 80 });
    const tun = []; for (let s = TUNNEL[0]; s <= TUNNEL[1]; s += 2.15) tun.push([0, s, 0, .80]); put('torii', [[0, 8.5], [0, 19], [0, 29.5], [0, 94], ...tun, [0, STAIR[0] - 3.4], [0, F(-7.5)], [0, F(-17.5)], [0, F(-27.5)]], { flat: true, far: 74 });
    // 灯籠: 墓地はほとんど消えている
    const lit = [], dead = []; for (let i = 0; i < 12; i++) (i === 7 || i === 8 ? dead : lit).push([(i % 2 ? 1 : -1) * 4.05, F(-3.2 - (i >> 1) * 8), R() * 6]); for (let i = 0; i < 10; i++) (i === 5 ? dead : lit).push([(i % 2 ? 1 : -1) * 4.05, -8 + (i >> 1) * 8.4 + 5, R() * 6]); for (let i = 0; i < 10; i++) ([0, 3, 7].includes(i) ? lit : dead).push([(i % 2 ? 1 : -1) * 4.1, 43 + (i >> 1) * 7.6, R() * 6]); for (const s of [88, 98.4, 115.6, 125]) for (const x of [-1, 1]) lit.push([x * 3.95, s, R() * 6]); for (let s = 134; s < 178; s += 7.2) for (const x of [-1, 1]) lit.push([x * 3.9, s, R() * 6]); for (const s of [STAIR[0] + 1, STAIR[0] + 6, STAIR[1] - .4]) for (const x of [-1, 1]) lit.push([x * 4.4, s, R() * 6]);
    put('lantern', lit); put('lantern_dead', dead); this.lampSpots = lit.map(([x, s]) => { const v = at3(x * .97, s, 1.7); v.s = s; return v; });
    const side = (a, b, n, f) => seq(n, (i) => f(i % 2 ? 1 : -1, a + (b - a) * (i + R()) / n, i)).filter(Boolean), GR = (a, b, n, l0, l1) => side(a, b, n, (k, s) => { const l = k * (l0 + R() ** 1.3 * (l1 - l0)); return clear(l, s, l0 - .2) && [l, s, R() * .8 - .4 + (k > 0 ? -.5 : .5), .8 + R() * .5]; });
    put('grave', [...side(F(-3), F(-37), 26, (k, s) => [k * (6.3 + R() * 6.5), s, R() * .8 - .4, .8 + R() * .5]), ...GR(10, 34, 8, 6.4, 12), ...GR(GRAVE[0] - 2, GRAVE[1], 108, 4.6, 14)]); put('sotoba', GR(GRAVE[0] - 2, GRAVE[1] + 2, 30, 4.9, 12)); put('jizo', [...seq(7, (i) => [-4.15 - (i % 2) * .25, 32.6 + i * .85, 1.35, .82 + R() * .25]), ...seq(6, (i) => [4.2, 128.5 + i * .9, -1.35, .82 + R() * .25]), ...side(2, 200, 16, (k, s) => dry(s, 9) && (s < STAIR[0] - 2 || s > STAIR[1] + 1) && [k * 4.3, s, -k * 1.3, .8 + R() * .3])], { far: 40 });
    put('fence', [...seq(14, (i) => [(i % 2 ? 1 : -1) * 5.3, F(-1 - (i >> 1) * 5.9), Math.PI / 2 + (R() - .5) * .08]), ...seq(12, (i) => [(i % 2 ? 1 : -1) * 5.3, -6 + (i >> 1) * 5.9, Math.PI / 2 + (R() - .5) * .08]), ...seq(8, (i) => [(i % 2 ? 1 : -1) * 4.45, 118.6 + (i >> 1) * 4.3 - (i > 3 ? 37 : 0), Math.PI / 2 + (R() - .5) * .1])]);
    const wild = (n, l0, l1, p, z) => side(-14, END - 8, n, (k, s) => { const l = k * (l0 + R() ** p * (l1 - l0)); return dry(s, 6.5) && clear(l, s, l0 - .1) && [l, s, R() * 6, z[0] + R() * z[1]]; }); put('rock_a', wild(74, 4.6, 12, 1, [.4, .9])); put('rock_b', wild(74, 4.6, 12, 1, [.4, .9])); put('rock_a', side(mid - 8, mid + 8, 22, (k, s) => [k * (3.4 + R() * 12), s, R() * 6, .5 + R() * .9])); put('higan', wild(430, 3.7, 9.7, 1.7, [.8, .7]), { cast: false, far: 32 }); put('grass', wild(2100, 3.55, 14.5, 1.4, [.7, 1.2]), { cast: false, far: 38 });
    put('nobori', [...seq(8, (i) => [(i % 2 ? 1 : -1) * 4.6, F(-7.6 - (i >> 1) * 8), (i % 2 ? 0 : Math.PI) + (R() - .5) * .3]), ...seq(6, (i) => [(i % 2 ? 1 : -1) * 4.6, 4.5 + (i >> 1) * 9, (i % 2 ? 0 : Math.PI) + (R() - .5) * .3])]);
    const trees = side(-22, END, 372, (k, s, i) => { const l = k * (8.2 + (i % 3) * 4.2 + R() * 2.6); return dry(s, 11) && (s < 122 || s > 180) && clear(l, s, 7.4) && [l, s, R() * 6, .75 + R() * .5]; }); put('cedar_a', trees.filter((_, i) => i % 2)); put('cedar_b', trees.filter((_, i) => !(i % 2)));
    const bam = side(119, 184, 118, (k, s) => { const l = k * (4.9 + R() ** 1.2 * 11); return clear(l, s, 4.6) && [l, s, R() * 6, .75 + R() * .4]; }); put('bamboo_a', bam.filter((_, i) => i % 2)); put('bamboo_b', bam.filter((_, i) => !(i % 2)));
    // 灯りのにじみ
    const gl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: this.u.uT, uK: this.lampK = { value: 1 } }, vertexShader: 'varying vec2 vU; varying float vF; uniform float uT; void main(){ vU=uv-.5; vec4 c=modelViewMatrix*instanceMatrix*vec4(0,0,0,1); float s=instanceMatrix[0][0]; vF=.85+.15*sin(uT*7.+instanceMatrix[3].z*3.)*sin(uT*3.1+instanceMatrix[3].x); c.xy+=position.xy*s; vF*=exp(c.z*.018)*smoothstep(-66.,-46.,c.z); gl_Position=projectionMatrix*c; }', fragmentShader: 'varying vec2 vU; varying float vF; uniform float uK; void main(){ float d=length(vU)*2.; float a=pow(max(0.,1.-d),2.6)*.30+pow(max(0.,1.-d*3.),2.)*.18; gl_FragColor=vec4(vec3(1.,.42,.13)*a*vF*uK,1.); }' }), this.lampSpots.length + 2); [...this.lampSpots, V(3.35, 4.95, -46.4), V(-3.35, 4.95, -46.4)].forEach((v, i) => gl.setMatrixAt(i, M.makeScale(i < this.lampSpots.length ? 3 : 4.2, 1, 1).setPosition(v))); gl.frustumCulled = false; gl.renderOrder = 5; this.world.add(gl);
    this._mist(); this.travel(this.s);
  }
  _mist() { // 地を這う霧
    const n = 26, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.mistU = { uT: this.u.uT, uNoise: this.u.uNoise, uCol: { value: C('#24315c') }, uA: { value: .5 }, uS: { value: this.s } }, vertexShader: 'varying vec2 vU; varying float vS,vZ,vE; uniform float uT,uS; void main(){ vU=uv; vS=instanceMatrix[3].x*.31+instanceMatrix[3].z*.17; vec3 p=position*vec3(instanceMatrix[0][0],instanceMatrix[1][1],1.); vec4 c=vec4(instanceMatrix[3].xyz,1.); float zz=mod(-c.z-uS,42.); c.z=-1.5-zz; vE=smoothstep(42.,36.,zz); c.x+=sin(uT*.05+vS*7.)*2.4; vec4 v=viewMatrix*c; v.xy+=p.xy; vZ=-v.z; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec2 vU; varying float vS,vZ,vE; uniform float uT,uA; uniform vec3 uCol; uniform sampler2D uNoise; void main(){ vec2 q=vU-.5; float e=smoothstep(.5,.06,length(q*vec2(1.,1.25))); float n=texture2D(uNoise,vU*vec2(.55,.3)+vec2(vS+uT*.006,uT*.002)).r*.65+texture2D(uNoise,vU*vec2(1.3,.8)+vec2(-uT*.011,vS)).r*.35; float a=e*smoothstep(.34,.86,n)*uA*vE*smoothstep(1.5,6.,vZ); gl_FragColor=vec4(uCol,a); }' });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const z = -5 - i / n * 40, x = ((i * 7.13) % 1 - .5) * 16; im.setMatrixAt(i, M.makeScale(11 + (i % 4) * 2, 2.4 + (i % 3) * .8, 1).setPosition(x, .75, z)); } im.frustumCulled = false; im.renderOrder = 4; this.scene.add(im); this.mist = im;
  }
  _look(p) { let i = 0; while (i < SCRIPT.length - 2 && p > SCRIPT[i + 1][0]) i++; const a = SCRIPT[i], b = SCRIPT[i + 1], k = THREE.MathUtils.smoothstep(p, a[0], b[0]); return (j, o) => typeof a[j] === 'number' ? a[j] + (b[j] - a[j]) * k : o.copy(a[j]).lerp(b[j], k); }
  update(dt) {
    this.t += dt; this.u.uT.value = this.t; const p = this.dawn, g = this._look(p), b = this.blood, red = Stage._r ||= C('#ff3a20'), U = this.skyU; g(1, U.uTop.value); g(2, U.uHor.value); U.uDawn.value = p; U.uBlood.value = b; if (b) { U.uHor.value.lerp(C('#4a1420'), b * .55); U.uTop.value.lerp(C('#12040c'), b * .4); }
    const d = THREE.MathUtils.smoothstep(p, .82, 1); g(3, this.moon.color).lerp(red, b * .55); this.moon.intensity = g(4); this.moon.position.set(-9 + 10 * d, 17 - 9.5 * d, -20 - 6 * d).applyAxisAngle(UP, -this.pose.a); if (this.water) { this.water.uMoon.value.copy(this.moon.position).normalize(); this.water.uMoonC.value.copy(this.moon.color); this.water.uFd.value = this.scene.fog.density; } g(5, this.hemi.color); this.hemi.intensity = 2.3 + d * .5; g(6, this.scene.fog.color); if (b) this.scene.fog.color.lerp(C('#2a0a14'), b * .5); this.scene.fog.density = g(7); if (this.mistU) { this.mistU.uCol.value.copy(this.scene.fog.color).multiplyScalar(1.7).lerp(this.moon.color, .06); this.mistU.uA.value = .55 - d * .2 + .30 * THREE.MathUtils.smoothstep(this.s, 34, 46) * (1 - THREE.MathUtils.smoothstep(this.s, 74, 90)); }
    const lk = 1 - d * .8; this._lamps(); for (const l of this.lamps) l.intensity = 16 * lk * l.userData.w * (.86 + .14 * Math.sin(this.t * 7 + l.userData.k) * Math.sin(this.t * 3.1 + l.userData.k * 2)); if (this.lampK) this.lampK.value = lk; this.sky.position.copy(this.camera.position);
  }
  /** 本物の光は近い四基だけ。道を進むにつれて次の灯籠へ受け渡す */
  _lamps() { if (!this.lampSpots) return; const s = this.s, L = this.lampSpots; let n = 0; const used = new Set(); for (const l of this.lamps) { const v = l.userData.v; if (v && v.s > s - 3.5 && v.s < s + 17) used.add(v); else l.userData.v = null; } for (const l of this.lamps) { if (!l.userData.v) { let b = null; for (const v of L) if (!used.has(v) && v.s > s - 1 && v.s < s + 17 && (!b || v.s < b.s)) b = v; if (b) { used.add(b); l.userData.v = b; } l.userData.w = 0; } const v = l.userData.v; if (!v) { l.userData.w = 0; continue; } l.position.copy(v).applyMatrix4(this.world.matrix); const d = v.s - s, w = THREE.MathUtils.smoothstep(d, -3.5, -.5) * (1 - THREE.MathUtils.smoothstep(d, 12.5, 17)); l.userData.w += (w - l.userData.w) * .12; n++; } }
  quality(q) { this.farK = [.62, .85, 1][q]; this.travel(this.s); const n = [512, 1024, 2048][q]; if (this.moon.shadow.mapSize.x !== n) { this.moon.shadow.mapSize.set(n, n); this.moon.shadow.map?.dispose(); this.moon.shadow.map = null; } if (this.mist) this.mist.count = [8, 16, 26][q]; }
}
