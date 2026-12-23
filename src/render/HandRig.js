// 一人称の手。カメラからは「各指の曲げ具合」と「手首の向き」だけを受け取り、関節は人が曲がる範囲でだけ動かす。
// 21 点をそのまま骨へ写すと、隠れた指の奥行きの誤差で指が折れ・ねじれ・交差するため(指を鳴らす形で特に崩れた)
import * as THREE from 'three';
import { load, cloneModel, noise } from './models.js';
import { handPoints } from '../input/handPose.js';
import { fingerExt } from '../input/GestureEngine.js';
import { SHAPES, HAND } from './handShapes.js';
export const HAND_OF = { flame_colonel: 'flame', pink_alchemist: 'mage', martial_artist: 'stand', sword_kirito: 'sword', shadow_user: 'shiki' };
export const GLOW = { flame_colonel: '#ff7a2a', pink_alchemist: '#ff5aa8', martial_artist: '#3df0c0', sword_kirito: '#58c8ff', shadow_user: '#8a6cff' };
const N = ['thumb', 'index', 'middle', 'ring', 'pinky'], V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), m4 = new THREE.Matrix4(), a = V(), b = V(), c = V(), q1 = Q(), q2 = Q(), X = V(), Y = V(), Z = V(), UP = new THREE.Vector3(0, 1, 0), clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;
// ---- 手の型 ---- 関節の並び: 親指(付け根の回転3, 第一, 第二) + 四本×(付け根, 第二, 第一, 開閉) = 21
const TILT = [-.17, -.035, .11, .25]; // 焼いた時の各指の開き(tools/models/hand.py)
const finger = (n, k) => { const x = Math.atan(TILT[n]); return [...HAND.flex.map((f, i) => HAND.rest[i] + f * k), x * (.45 + .62 * Math.min(1, Math.max(0, k) * 1.4))]; };
const vec = (s) => [...s.thumb, ...s.curl.flatMap((k, n) => n === 1 && s.middle ? s.middle : finger(n, k))];
const J = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, vec(s)])), NAME = { open: 'open', relaxed: 'relax', fist: 'fist', point: 'point', pistol: 'point', snapReady: 'ready', snapDone: 'done', grip: 'grip', thumbUp: 'up' };
const mix = (p, q, t, o = []) => { for (let i = 0; i < 21; i++) o[i] = p[i] + (q[i] - p[i]) * t; return o; };
// 伸び具合(0..1) → 曲げ(0..1)。合成した手で測った対応を逆に引く
let LUT; const curlOf = (e, f) => { LUT ||= [1, 2, 3, 4].map((n) => Array.from({ length: 21 }, (_, i) => fingerExt(handPoints({ curl: Array(5).fill(i / 20) }).map((p) => ({ x: -p[0], y: -p[1], z: p[2] })), n))); const L = LUT[f - 1]; for (let i = 1; i < 21; i++) if (e >= L[i]) return clamp((i - 1 + (L[i - 1] - e) / Math.max(1e-4, L[i - 1] - L[i])) / 20, 0, 1); return 1; };
/** 21 点から、崩れない関節の角度を作る */
function live(w, out) {
  const k = [1, 2, 3, 4].map((f) => curlOf(fingerExt(w, f), f)), te = clamp(fingerExt(w, 0), 0, 1), grip = ss(Math.min(k[1], k[2]), .45, .85), idx = ss(k[0], .35, .8), th = [];
  for (let i = 0; i < 5; i++) { const loose = J.relax[i] + (J.open[i] - J.relax[i]) * te, closed = J.point[i] + (J.fist[i] - J.point[i]) * idx, up = J.up[i], g = closed + (up - closed) * ss(te, .72, .95); th[i] = loose + (g - loose) * grip; }
  for (let i = 0; i < 5; i++) out[i] = th[i]; k.forEach((q, n) => finger(n, q).forEach((v, i) => { out[5 + n * 4 + i] = v; })); const d = Math.hypot(w[4].x - w[12].x, w[4].y - w[12].y, w[4].z - w[12].z); return { pinch: (1 - ss(d, .024, .050)) * (1 - ss(k[1], .72, .92)) };
}
const VIEW = { snap: Q().setFromEuler(new THREE.Euler(-.10, 2.02, .12)) }; // 親指と中指が合わさる所が見える、手のひら側
export class HandRig {
  constructor(side) { this.side = side; this.sign = side === 'left' ? -1 : 1; this.root = new THREE.Group(); this.root.visible = false; this.pos = V().set(this.sign * .3, -.5, -.5); this.kick = V(); this.kv = V(); this.show = 0; this.charge = 0; this.glow = 0; this.j = [...J.relax]; this.tj = [...J.relax]; this.wrist = Q(); this.sw = 0; this.snapT = 9; this.awake = 0; this.when = 'act'; }
  async set(character) {
    if (this.character === character) return; this.character = character; const model = await load(`hand_${HAND_OF[character]}`); if (this.character !== character) return; if (this.model) { this.root.remove(this.model); }
    const g = this.model = cloneModel(model); this.B = {}; this.restDir = {}; g.traverse((o) => {
      if (o.isBone) this.B[o.name] = o;
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.material = o.material.clone(); const u = this.u = { uG: { value: new THREE.Color(GLOW[character]) }, uK: { value: 0 }, uT: { value: 0 }, uNoise: { value: noise() } }; if (o.material.emissiveMap) { o.material.emissiveIntensity = 1; this.em = o.material; } else this.em = null;
        o.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform vec3 uG; uniform float uK,uT; uniform sampler2D uNoise;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float f=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4); float n=texture2D(uNoise,vB.xy*3.+vec2(0.,-uT*.35)).r; totalEmissiveRadiance+=uG*(f*(.10+uK*1.1)+uK*.8*smoothstep(.62,.8,n+vB.y*1.6)); }'); }; o.material.customProgramCacheKey = () => 'hand'; }
    });
    const W = (n) => { const o = this.B[n]; const v = V(); let p = o; while (p && p.isBone) { v.add(p.position); p = p.parent; } return v; };
    this.ax = N.map((f) => { const d = W(f + 1).sub(W(f + 0)).normalize(); return V().crossVectors(d, c.set(0, 0, -1)).normalize(); }); this.palm = basis(W('middle0'), W('index0'), W('pinky0'), Q()); this._bones();
    if (character === 'sword_kirito') this.B.wrist.add(this._blade());
    this.root.add(g); if (!this.arm) this._arm(); this.B.wrist.add(this.arm); this.arm.material.color.set({ flame: 0x10203c, mage: 0xb5a8a4, stand: 0x6a4a16, sword: 0x0b0b0e, shiki: 0x11152c }[HAND_OF[character]]); this.arm.material.metalness = HAND_OF[character] === 'stand' ? .8 : 0;
  }
  /** 黒い刀身に青い刃文が走る剣。握った拳の人差し指側へ伸びる */
  _blade() {
    const L = .80, g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(-.011, 0); sh.lineTo(-.011, L - .05); sh.quadraticCurveTo(-.010, L, .012, L + .01); sh.lineTo(.014, L - .06); sh.lineTo(.014, 0); const bg = new THREE.ExtrudeGeometry(sh, { depth: .002, bevelEnabled: true, bevelThickness: .003, bevelSize: .006, bevelSegments: 1, steps: 1 }); bg.scale(.72, 1, 1); bg.translate(0, .075, -.001);
    const p = bg.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - .05 * (p.getY(i) / L) ** 2); bg.computeVertexNormals(); const u = this.bu = { uK: { value: 0 }, uT: { value: 0 } }, m = new THREE.MeshStandardMaterial({ color: 0x23262e, metalness: .9, roughness: .28 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform float uK,uT;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float x=vB.x+.05*(vB.y/.80)*(vB.y/.80); float h=smoothstep(-.002+.0025*sin(vB.y*60.),.010,x); float r=smoothstep(.10,.0,abs(fract(vB.y*.8-uT*.55)-.5))*.8; totalEmissiveRadiance+=vec3(.10,.55,1.)*h*(1.1+r+uK*2.6); }'); };
    const b = new THREE.Mesh(bg, m), dark = new THREE.MeshStandardMaterial({ color: 0x14151a, metalness: .6, roughness: .5 }), gold = new THREE.MeshStandardMaterial({ color: 0x9a8450, metalness: .9, roughness: .35 }); const grip = new THREE.Mesh(new THREE.CylinderGeometry(.011, .012, .19, 10), dark); grip.position.y = -.025; const gu = new THREE.Mesh(new THREE.CylinderGeometry(.040, .040, .007, 20), gold); gu.position.y = .073; gu.scale.z = .8; const po = new THREE.Mesh(new THREE.SphereGeometry(.016, 10, 8), gold); po.position.y = -.122; g.add(b, grip, gu, po); g.traverse((o) => (o.frustumCulled = false));
    // 拳の中心を通し、小指側から人差し指側へ向ける
    const W = (n) => { const v = V(); let o = this.B[n]; while (o?.isBone && o.name !== 'wrist') { v.add(o.position); o = o.parent; } return v; }; const i = W('index0'), q = W('pinky0'), z = V().crossVectors(W('middle0'), V().copy(q).sub(i)).normalize(), d = i.clone().sub(q).normalize().addScaledVector(W('middle0').normalize(), 1.15).normalize(); g.position.copy(i).add(q).multiplyScalar(.5).addScaledVector(z, this._palmSide(z) * .034).addScaledVector(W('middle0').normalize(), -.012); g.quaternion.setFromUnitVectors(Y.set(0, 1, 0), d); this.blade = g; return g;
  }
  _palmSide(z) { return -Math.sign(z.z) || 1; }
  _arm() { const g = new THREE.CylinderGeometry(.040, .062, .7, 20, 4, true); g.scale(1, 1, .88); g.translate(0, -.41, 0); const m = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide }); this.arm = new THREE.Mesh(g, m); this.arm.frustumCulled = false; }
  _bones() { const j = this.j, B = this.B; a.set(j[0], j[1], j[2]); const l = a.length(); B.thumb0.quaternion.setFromAxisAngle(l > 1e-5 ? a.divideScalar(l) : UP, l); for (let i = 0; i < 2; i++) B[`thumb${i + 1}`].quaternion.setFromAxisAngle(this.ax[0], j[3 + i]); for (let n = 1; n < 5; n++) { const o = 5 + (n - 1) * 4; for (let i = 0; i < 3; i++) { const q = B[N[n] + i].quaternion.setFromAxisAngle(this.ax[n], j[o + i]); if (!i) q.premultiply(q2.setFromAxisAngle(Z.set(0, 0, 1), j[o + 3])); } } B.wrist.quaternion.copy(this.wrist); }
  /** world: MediaPipe の 21 点(m)  k: 追いつく割合  hint: 合成した手なら型の名前 [a, b, t] */
  pose(world, k = 1, hint = null) {
    if (!this.model) return; const s = this.sign, P = (i, o) => o.set(-world[i].x * s, -world[i].y, world[i].z), o = P(0, X).clone(); P(9, a).sub(o); P(5, b).sub(o); P(17, c).sub(o); basis(a, b, c, q1); q1.multiply(q2.copy(this.palm).invert());
    // 腕が下から伸びて見える範囲に手首の傾きを収める
    a.copy(UP).applyQuaternion(q1); const lean = a.angleTo(UP); if (lean > .85) { q2.setFromUnitVectors(a, UP); q1.premultiply(Q().slerp(q2, 1 - .85 / lean)); }
    let pinch = 0; if (this.character === 'sword_kirito') this.tj = J.grip; else if (hint) this.tj = mix(J[NAME[hint[0]]], J[NAME[hint[1]]], hint[2]); else ({ pinch } = live(world, this.tj = this._t ||= [])); this.pinch = pinch;
    this.wrist.slerp(q1, k); mix(this.j, this.tj, k, this.j); this._bones();
  }
  /** 力を出した瞬間に手を見せ、少しだけ弾く */
  punch(x, y, z) { this.kv.x += x; this.kv.y += y; this.kv.z += z; this.wake(.5); }
  wake(s) { this.awake = Math.max(this.awake, s); }
  snap() { this.snapT = 0; this.wake(.62); }
  /** when: 'act'=技を出す間だけ見せる 'always'=いつも 'never'=出さない */
  update(dt, hand, aim, t, asp = 1.6) {
    const on = !!hand?.present; this.awake = on ? Math.max(0, this.awake - dt) : 0; const vis = on && this.when !== 'never' && (this.when === 'always' || this.awake > 0) ? 1 : 0; this.show += (vis - this.show) * (1 - Math.exp(-dt * (vis ? 22 : 9))); this.root.visible = this.show > .03 && !!this.model; const s = this.sign;
    if (this.model && hand?.world) {
      this.pose(hand.world, 1 - Math.exp(-dt * (hand.ghost ? 6 : 20)), hand.hint); this.snapT += dt; const fl = this.character === 'flame_colonel', T = this.snapT, w = fl ? Math.max(hand.primed || T < .30 ? 1 : 0, hand.hint ? 0 : this.pinch) : 0; this.sw += (w - this.sw) * (this.show < .15 ? 1 : 1 - Math.exp(-dt * (T < .1 ? 60 : 20))); if (hand.hint) this.sw = w ? 1 : this.sw;
      if (this.sw > .01) { const d = T < .34 ? ss(T, .0, .045) : 0; mix(J.ready, J.done, d, this._s ||= []); if (hand.primed && T > .3) { const q = .004 * Math.sin(t * 38) * (hand.charge || 0); this._s[6] += q; this._s[3] += q; } mix(this.j, this._s, this.sw, this.j); this.wrist.slerp(VIEW.snap, this.sw); this._bones(); }
      else if (this.character === 'martial_artist' && this.awake > .12) { mix(this.j, J.fist, 1 - Math.exp(-dt * 40), this.j); this._bones(); }
    }
    const spread = Math.min(1, asp / 1.6), tx = aim.x * .24 * spread + s * .175 * spread, ty = aim.y * .10 - .225 - (1 - this.show) * .30, tz = -.58 + clamp((hand?.depth ?? .55) - .55, -.25, .25) * .3;
    const k = 1 - Math.exp(-dt * 26); this.pos.x += (tx - this.pos.x) * k; this.pos.y += (ty - this.pos.y) * k; this.pos.z += (tz - this.pos.z) * k; this.kv.addScaledVector(this.kick, -260 * dt).multiplyScalar(Math.exp(-17 * dt)); this.kick.addScaledVector(this.kv, dt); this.root.position.copy(this.pos).add(this.kick); if (!this.root.visible) return;
    a.set(0, 0, 1).applyQuaternion(this.wrist); b.copy(UP).applyQuaternion(this.wrist); const f = clamp(-b.z * 1.1, 0, 1); this.fw = (this.fw || 0) + (f - (this.fw || 0)) * k; this.model.scale.set(s, 1, 1); this.model.rotation.set(-.12 + .6 * this.fw, 0, 0); // 前へ突き出した手は、甲が見えるように少し起こす
    this.glow += ((this.charge) - this.glow) * (1 - Math.exp(-dt * 10)); if (this.u) { this.u.uK.value = this.glow; this.u.uT.value = t; } if (this.bu) { this.bu.uK.value = this.glow; this.bu.uT.value = t; } if (this.em) this.em.emissiveIntensity = .7 + this.glow * 5 + .15 * Math.sin(t * 2);
  }
  /** 手のひら / 指先の世界座標 */
  tip(out, n = 'middle2') { const o = this.B?.[n]; return o ? o.getWorldPosition(out) : this.root.getWorldPosition(out); }
}
function basis(mid, idx, pin, out) { Y.copy(mid).normalize(); X.copy(pin).sub(idx).normalize(); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); m4.makeBasis(X, Y, Z); return out.setFromRotationMatrix(m4); }
