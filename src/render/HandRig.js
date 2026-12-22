// 認識した手の形をそのまま写す一人称の手。各骨の向きを 21 点の向きに合わせる
import * as THREE from 'three';
import { load, cloneModel, noise } from './models.js';
import { FINGERS, handPoints, mixPose } from '../input/handPose.js';
export const HAND_OF = { flame_colonel: 'flame', pink_alchemist: 'mage', martial_artist: 'stand', sword_kirito: 'sword', shadow_user: 'shiki' };
export const GLOW = { flame_colonel: '#ff7a2a', pink_alchemist: '#ff5aa8', martial_artist: '#3df0c0', sword_kirito: '#58c8ff', shadow_user: '#8a6cff' };
const N = ['thumb', 'index', 'middle', 'ring', 'pinky'], V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), m4 = new THREE.Matrix4(), a = V(), b = V(), c = V(), q1 = Q(), q2 = Q(), X = V(), Y = V(), Z = V();
export class HandRig {
  constructor(side) { this.side = side; this.sign = side === 'left' ? -1 : 1; this.root = new THREE.Group(); this.root.visible = false; this.pos = V().set(this.sign * .3, -.5, -.5); this.kick = V(); this.kv = V(); this.show = 0; this.charge = 0; this.glow = 0; this.rest = this.relaxed(); }
  relaxed() { return handPoints({ ...mixPose('relaxed', 'open', .2), rot: [-.25, 0, 0], left: this.side === 'left' }).map((p) => ({ x: -p[0], y: -p[1], z: p[2] })); }
  async set(character) {
    if (this.character === character) return; this.character = character; const model = await load(`hand_${HAND_OF[character]}`); if (this.character !== character) return; if (this.model) { this.root.remove(this.model); }
    const g = this.model = cloneModel(model); this.B = {}; this.restDir = {}; g.traverse((o) => {
      if (o.isBone) this.B[o.name] = o;
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.material = o.material.clone(); const u = this.u = { uG: { value: new THREE.Color(GLOW[character]) }, uK: { value: 0 }, uT: { value: 0 }, uNoise: { value: noise() } }; if (o.material.emissiveMap) { o.material.emissiveIntensity = 1; this.em = o.material; } else this.em = null;
        o.material.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform vec3 uG; uniform float uK,uT; uniform sampler2D uNoise;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float f=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4); float n=texture2D(uNoise,vB.xy*3.+vec2(0.,-uT*.35)).r; totalEmissiveRadiance+=uG*(f*(.10+uK*1.5)+uK*1.4*smoothstep(.62,.8,n+vB.y*1.6)); }'); }; o.material.customProgramCacheKey = () => 'hand'; }
    });
    const W = (n) => { const o = this.B[n]; const v = V(); let p = o; while (p && p.isBone) { v.add(p.position); p = p.parent; } return v; };
    N.forEach((f) => { for (let i = 0; i < 3; i++) { const s = W(f + i); if (i < 2) this.restDir[f + i] = W(f + (i + 1)).sub(s).normalize(); else this.restDir[f + i] = this.restDir[f + 1].clone(); } }); const im = W('index0'), pm = W('pinky0'), mm = W('middle0'); this.palm = basis(mm, im, pm, Q());
    if (character === 'sword_kirito') this.B.wrist.add(this._blade());
    this.root.add(g); if (!this.arm) this._arm(); this.arm.material.color.set({ flame: 0x10203c, mage: 0xb5a8a4, stand: 0x6a4a16, sword: 0x0b0b0e, shiki: 0x11152c }[HAND_OF[character]]); this.arm.material.metalness = HAND_OF[character] === 'stand' ? .8 : 0;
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
  _arm() { const g = new THREE.CylinderGeometry(.050, .115, 1.3, 20, 8, true); g.translate(0, -.65, 0); const m = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide }); this.arm = new THREE.Mesh(g, m); this.arm.frustumCulled = false; this.root.add(this.arm); }
  /** world: MediaPipe の 21 点(m) */
  pose(world, k = 1) {
    if (!this.model) return; const s = this.sign, w = this.w ||= world.map(() => V()); for (let i = 0; i < 21; i++) { a.set(-world[i].x * s, -world[i].y, world[i].z); w[i].lerp(a, k); }
    a.copy(w[9]).sub(w[0]); b.copy(w[5]).sub(w[0]); c.copy(w[17]).sub(w[0]); basis(a, b, c, q1); const wr = q1.multiply(q2.copy(this.palm).invert()); this.B.wrist.quaternion.copy(wr);
    N.forEach((f, n) => { const J = FINGERS[n]; const par = q2.copy(wr); for (let i = 0; i < 3; i++) { a.copy(w[J[i + 1]]).sub(w[J[i]]).normalize(); const r = this.restDir[f + i]; b.copy(r).applyQuaternion(par); const d = Q().setFromUnitVectors(b, a), world = d.multiply(par); this.B[f + i].quaternion.copy(q1.copy(par).invert().multiply(world)); par.copy(world); } }); this.wrist = wr.clone();
  }
  punch(x, y, z) { this.kv.x += x; this.kv.y += y; this.kv.z += z; }
  /** 画面上の狙いの少し外側・下に手を置く */
  update(dt, hand, aim, t, asp = 1.6) {
    const on = hand?.present ? 1 : 0; this.show += (on - this.show) * (1 - Math.exp(-dt * (on ? 14 : 6))); this.root.visible = this.show > .02 && !!this.model; if (!this.root.visible) return; const s = this.sign; if (hand?.world) this.pose(hand.world, 1 - Math.exp(-dt * 38)); else if (!this.w) this.pose(this.rest);
    const spread = Math.min(1, asp / 1.6), tx = aim.x * .37 * spread + s * .105, ty = aim.y * .16 - .205 - (1 - this.show) * .42, tz = -.56 + THREE.MathUtils.clamp((hand?.depth ?? .55) - .55, -.25, .25) * .35;
    const k = 1 - Math.exp(-dt * 26); this.pos.x += (tx - this.pos.x) * k; this.pos.y += (ty - this.pos.y) * k; this.pos.z += (tz - this.pos.z) * k; this.kv.addScaledVector(this.kick, -260 * dt).multiplyScalar(Math.exp(-17 * dt)); this.kick.addScaledVector(this.kv, dt);
    this.root.position.copy(this.pos).add(this.kick); this.model.scale.set(s, 1, 1); { const w = this.w, f = w ? THREE.MathUtils.clamp((w[0].z - w[9].z) / .085, 0, 1) : 0; this.fw = (this.fw || 0) + (f - (this.fw || 0)) * k; this.model.rotation.set(-.12 + .85 * this.fw, 0, 0); this.root.position.y -= .03 * this.fw; } // 前へ突き出した手は、甲が見えるように少し起こす
    if (this.arm && this.wrist) { a.set(0, -.102, -.004).applyQuaternion(this.wrist).applyEuler(this.model.rotation); a.x *= s; this.arm.position.copy(a); const e = b.set(s * .20, -.62, .30).sub(a); this.arm.quaternion.setFromUnitVectors(c.set(0, -1, 0), e.normalize()); }
    this.glow += ((this.charge) - this.glow) * (1 - Math.exp(-dt * 10)); if (this.u) { this.u.uK.value = this.glow; this.u.uT.value = t; } if (this.bu) { this.bu.uK.value = this.glow; this.bu.uT.value = t; } if (this.em) this.em.emissiveIntensity = .7 + this.glow * 5 + .15 * Math.sin(t * 2);
  }
  /** 手のひら / 指先の世界座標 */
  tip(out, n = 'middle2') { const o = this.B?.[n]; return o ? o.getWorldPosition(out) : this.root.getWorldPosition(out); }
}
function basis(mid, idx, pin, out) { Y.copy(mid).normalize(); X.copy(pin).sub(idx).normalize(); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); m4.makeBasis(X, Y, Z); return out.setFromRotationMatrix(m4); }
