import * as THREE from 'three';
import { cloneModel, noise } from '../render/models.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, clamp = THREE.MathUtils.clamp, t1 = V(), t2 = V(), m4 = new THREE.Matrix4();
// 役割: 走る屍で焦らせ、鎧で狙いを変えさせ、呪い吐きで手を払わせる
export const KINDS = {
  walker: { hp: 84, pace: 1.95, dmg: 11, score: 100, r: .34, h: 1.72, name: '屍' },
  runner: { hp: 54, pace: 1.35, dmg: 9, score: 140, r: .32, h: 1.55, name: '走り屍' },
  shroud: { hp: 92, pace: 2.3, dmg: 12, score: 170, r: .32, h: 1.68, name: '白装束', blink: 3.2 },
  armored: { hp: 200, pace: 1.7, dmg: 17, score: 240, r: .40, h: 1.85, name: '落武者', guard: true },
  spitter: { hp: 84, pace: 1.6, dmg: 12, score: 200, r: .40, h: 1.7, name: '呪い吐き', range: 9.5 },
  lord: { hp: 4200, pace: 1.1, dmg: 22, score: 5000, r: .78, h: 1.95, name: '山門の主', scale: 1.95, boss: true, range: 3.6 }
};
export function enemyMaterial(src, uT) {
  const m = src.clone(); m.side = THREE.DoubleSide; const u = m.userData.u = { uDis: { value: 0 }, uDisC: { value: new THREE.Color('#ff6a1a') }, uHit: { value: 0 }, uHitC: { value: new THREE.Color(1, 1, 1) }, uRim: { value: .5 }, uRimC: { value: new THREE.Color('#7f9cff') }, uCut: { value: new THREE.Vector4(0, 1, 0, 0) }, uCutS: { value: 0 }, uM: { value: new THREE.Matrix4() }, uFrz: { value: 0 }, uEye: { value: 1 }, uT, uNoise: { value: noise() }, uChar: { value: 0 }, uFade: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB,vCt; uniform mat4 uM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvCt=transformed; transformed=(uM*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vB,vCt; uniform float uDis,uHit,uRim,uCutS,uFrz,uEye,uT,uChar,uFade; uniform vec3 uDisC,uHitC,uRimC; uniform vec4 uCut; uniform sampler2D uNoise; float disE,cutE;`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ float w=texture2D(uNoise,vB.xy*.9+vB.z*.37).r*.72+texture2D(uNoise,vB.zy*2.6+.3).r*.28; disE=0.; if(uDis>0.){ float d=w+.10-uDis*1.2; if(d<0.) discard; disE=smoothstep(.10,.0,d); } cutE=0.; if(uCutS!=0.){ float d=(dot(vCt,uCut.xyz)-uCut.w)*uCutS; if(d<0.) discard; cutE=smoothstep(.035,.0,d); } if(uFade<1.){ if(fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)>uFade) discard; }
        if(!gl_FrontFacing) diffuseColor.rgb=vec3(.16,.006,.006)*(.5+w); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.010,.010),uChar); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(.75,1.05,1.),uFrz*.8); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance*=uEye*2.6; { float f=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.6); float up=.25+.75*smoothstep(-.3,.8,normalize(vNormal).y+normalize(vNormal).x*-.35); totalEmissiveRadiance+=uRimC*uRim*f*f*up*1.1+uHitC*uHit*(.25+f*1.6); totalEmissiveRadiance+=uDisC*(disE*disE*5.)+uDisC*cutE*3.2; if(uChar>0.){ float w=texture2D(uNoise,vB.xy*2.2+vec2(vB.z,uT*.05)).r; totalEmissiveRadiance+=uDisC*uChar*smoothstep(.60,.78,w)*2.2; } }`);
  }; m.customProgramCacheKey = () => 'enemy'; return m;
}
const POOL = {};
export class Enemy {
  constructor(kind, model, world) {
    this.kind = kind; this.K = KINDS[kind]; this.model = model; this.w = world; this.root = new THREE.Group(); this.body = cloneModel(model); this.root.add(this.body); this.scale = this.K.scale || 1; this.B = {}; this.mats = [];
    this.body.traverse((o) => { if (o.isBone) this.B[o.name] = o; if (o.isSkinnedMesh) { this.mesh = o; o.material = enemyMaterial(o.material, world.uT); this.mat = o.material; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } }); this.u = this.mat.userData.u;
    this.mixer = new THREE.AnimationMixer(this.body); this.A = {}; for (const [k, c] of Object.entries(model.clips)) { const a = this.A[k] = this.mixer.clipAction(c); if (!['walk', 'idle'].includes(k)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } } world.scene.add(this.root);
  }
  static get(kind, model, world) { const p = POOL[kind]?.pop(); const e = p || new Enemy(kind, model, world); return e; }
  spawn({ x, z, rise = false, hp = 1, speed = 1 }) {
    Object.assign(this, { g: 0, age: 0, stagAt: -9, x, z, y: 0, vy: 0, vx: 0, vz: 0, dead: false, gone: false, st: rise ? 'rise' : 'come', t: 0, hpMax: this.K.hp * hp, hp: this.K.hp * hp, speed: speed * (.9 + R() * .22), stag: 0, cd: .05 + R() * .45, atk: null, burn: 0, burnT: 0, spin: 0, frozen: false, pend: 0, blinkT: this.K.blink ? 1.4 + R() * 2 : 0, lane: 0, marked: 0, throwN: 0, hitF: 0, moan: 2 + R() * 6, kdir: null });
    const u = this.u; u.uDis.value = 0; u.uHit.value = 0; u.uCutS.value = 0; u.uM.value.identity(); u.uFrz.value = 0; u.uChar.value = 0; u.uFade.value = rise ? 1 : 0; u.uEye.value = 1; u.uRim.value = this.K.boss ? .9 : .55; if (this.twin) { this.twin.visible = false; }
    this.root.visible = true; this.root.scale.setScalar(this.scale * (this.K.boss ? 1 : .95 + R() * .12)); this.root.rotation.set(0, 0, 0); this.mesh.castShadow = true; this.mixer.stopAllAction(); this.mixer.timeScale = 1; this.cur = null; if (rise) this.y = -1.75; this.play(rise ? 'idle' : 'walk', 0); this.mixer.setTime?.(0); this.A[this.cur].time = R() * 1; this._place(0); return this;
  }
  play(n, f = .18) { if (this.cur === n && this.A[n].loop === THREE.LoopRepeat) return; const a = this.A[n] || this.A.idle, b = this.A[this.cur]; a.reset(); a.timeScale = 1; a.setEffectiveWeight(1); a.play(); if (b && b !== a) f ? b.crossFadeTo(a, f, false) : b.stop(); this.cur = n; }
  bone(n, out = V()) { return this.B[n].getWorldPosition(out); }
  head(out = V()) { return this.bone('head', out).add(t2.set(0, .09 * this.scale, 0)); }
  core(out = V()) { this.bone('chest', out); return out.add(t2.set(0, .02, .16 * this.scale).applyAxisAngle(t1.set(0, 1, 0), this.root.rotation.y)); }
  center(out = V()) { return out.set(this.x, this.y + this.g + this.K.h * .62 * this.scale, this.z); }
  get dist() { return Math.hypot(this.x, this.z); }
  get alive() { return !this.dead && !this.gone; }
  /** 点と体の当たり。頭・胴・外れ */
  test(p, r) { if (!this.alive || this.y < -1.1) return null; this.head(t1); if (t1.distanceTo(p) < r * .75 + .17 * this.scale) return 'head'; if (this.K.boss && this.core(t1).distanceTo(p) < r + .30) return 'core'; const H = this.K.h * this.scale, dx = p.x - this.x, dz = p.z - this.z, y0 = this.y + this.g, cy = clamp(p.y, y0 + .25, y0 + H * .86); return dx * dx + dz * dz + (p.y - cy) ** 2 < (r + this.K.r * this.scale) ** 2 ? 'body' : null; }
  hit(o) { // {dmg, point, dir, how, part, heavy, ang}
    if (!this.alive) return {}; let d = o.dmg, blocked = false; if (o.part === 'head') d *= 1.9; if (o.part === 'core') d *= this.st === 'stun' ? 3.6 : 2.2; else if (this.K.boss && this.st === 'stun') d *= 1.6;
    if (this.K.guard && o.part !== 'head' && !o.heavy && this.st !== 'stun') { blocked = true; d *= .16; }
    if (this.w.stopped()) { this.pend += d; this.pendO = o; this.u.uHit.value = .5; return { stopped: true, blocked }; }
    this.hp -= d; this.hitF = 1; this.u.uHitC.value.set(blocked ? '#ffd9a0' : o.col || '#ffffff'); if (this.K.boss && !this.w.tut) { this.poise = (this.poise || 0) + d; }
    if (this.hp <= 0) { this.die(o); return { killed: true, dmg: d, head: o.part === 'head', core: o.part === 'core' }; }
    if (!blocked && !this.K.boss && (o.heavy || o.part === 'head' || d > this.hpMax * .28) && this.st !== 'rise' && (this.age - this.stagAt > 1.7 || o.part === 'head')) { this.stagAt = this.age; this.stag = o.heavy ? .62 : .40; this.st = 'stagger'; this.atk = null; this.play('hit', .05); if (o.dir) { this.vx += o.dir.x * (o.push ?? 1.6); this.vz += o.dir.z * (o.push ?? 1.6); } }
    if (this.K.boss && this.poise > this.hpMax * .16 && this.st === 'come') { this.poise = 0; this.stun(3.2); this.w.on('bossStun', this); } return { dmg: d, blocked, head: o.part === 'head', core: o.part === 'core' };
  }
  stun(t) { this.st = 'stun'; this.t = 0; this.stag = t; this.atk = null; this.play(this.A.stun ? 'stun' : 'hit', .12); }
  ignite(t, tick) { this.burn = Math.max(this.burn, t); this.tick = tick; }
  parried() { if (this.K.boss) { this.stun(4.0); this.poise = 0; } else { this.st = 'stagger'; this.stag = 1.1; this.atk = null; this.play('hit', .04); this.vz -= 5.5; this.vx += this.x * .8; } }
  die(o) {
    this.dead = true; this.t = 0; this.how = o.how || 'burn'; this.kdir = (o.dir || V(0, 0, -1)).clone(); const u = this.u, h = this.how; this.mixer.timeScale = 1; if (this.K.boss) { this.play('death', .1); u.uDisC.value.set('#ff8a3a'); return; }
    if (h === 'slash') { // 斬られた角度のまま二つに分かれる
      const a = o.ang ?? 0; const nx = -Math.sin(a), ny = Math.cos(a); this.mixer.timeScale = 0; const c = this.center(t1); if (o.point) c.y = this.g + clamp(o.point.y - this.g, .7, 1.45); t2.set(nx, ny, 0).applyAxisAngle(V(0, 1, 0), -this.root.rotation.y); if (t2.y < 0) t2.negate(); this.cut = t2.clone(); const loc = this.root.worldToLocal(c.clone()); this.cutP = loc; u.uCut.value.set(t2.x, t2.y, t2.z, loc.dot(t2)); u.uCutS.value = -1; u.uDisC.value.set(o.col || '#8fe0ff');
      if (!this.twin) { const m = enemyMaterial(this.mat, this.w.uT); this.twin = new THREE.SkinnedMesh(this.mesh.geometry, m); this.twin.frustumCulled = false; this.twin.bind(this.mesh.skeleton, this.mesh.bindMatrix); this.mesh.parent.add(this.twin); this.tu = m.userData.u; } this.twin.visible = true; const q = this.tu; q.uCut.value.copy(u.uCut.value); q.uCutS.value = 1; q.uDis.value = 0; q.uM.value.identity(); q.uDisC.value.copy(u.uDisC.value); q.uEye.value = 1; this.slip = Math.sign(o.slip || (R() - .5)) || 1;
    } else { this.play(h === 'punch' ? 'death2' : (R() < .5 && this.A.death2 ? 'death2' : 'death'), .06); u.uDisC.value.set({ burn: '#ff6a1a', petal: '#ff66b0', punch: '#4af0c4', shadow: '#7a5cff', dawn: '#ffc070', coffin: '#b06bff' }[h] || '#ff6a1a'); if (h === 'punch') { this.vx = this.kdir.x * 9; this.vz = this.kdir.z * 12; this.vy = 3.4; this.spin = (R() - .5) * 5; } if (h === 'burn') u.uChar.value = .3; }
    u.uEye.value = 0; if (this.tu) this.tu.uEye.value = h === 'slash' ? 1 : 0;
  }
  _dying(dt) {
    const u = this.u, fx = this.w.fx, h = this.how, t = this.t; if (this.K.boss) { u.uDis.value = clamp((t - 2.4) / 2.6, 0, 1); u.uChar.value = clamp(t / 2, 0, 1); if (t < 4.6) { fx.embers(this.center(t1), 2, 0xff8a3a, 1.6); if (R() < .3) fx.ash(t1.set(this.x, this.g + .2, this.z), 3); } if (t > 5.1) this.free(); return; }
    let end = 1.7, s = .55;
    if (h === 'slash') {
      const l = clamp(t / .9, 0, 1), k = l * l; const q = this.tu.uM.value, ax = t1.crossVectors(this.cut, t2.set(0, 0, 1)).normalize(), p = this.cutP; if (ax.y > 0) ax.negate(); const slide = .10 * Math.min(1, t * 5) + .42 * k, fall = 1.15 * k; q.makeTranslation(-p.x, -p.y, -p.z); q.premultiply(m4.makeRotationAxis(V(0, 0, 1), (ax.x > 0 ? -1 : 1) * k * 1.5)); q.premultiply(m4.makeTranslation(p.x + ax.x * slide, p.y + ax.y * slide - fall, p.z + k * .1));
      const f = clamp((t - .25) / .7, 0, 1) ** 2; u.uM.value.makeRotationX(-f * 1.45); s = .55; end = 1.55; this.tu.uDis.value = clamp((t - s) / .95, 0, 1); if (t < .5 && R() < .6) fx.blood(this.center(t1), null, .5);
    } else if (h === 'punch') { s = .5; end = 1.3; this.root.rotation.z += this.spin * dt; if (t < .35 && R() < .6) fx.impact(this.center(t1), 0x4af0c4, .3); }
    else if (h === 'shadow') { s = .2; end = 1.2; this.y -= dt * 1.7; } else if (h === 'dawn') { s = 0; end = 1.6; u.uChar.value = Math.min(1, t * 2.5); }
    else if (h === 'petal') { s = .12; end = 1.15; } else if (h === 'coffin') { s = .9; end = 1.6; this.root.scale.x = this.root.scale.z = Math.max(.02, 1 - clamp((t - .9) * 3, 0, 1)); } else { u.uChar.value = Math.min(1, .3 + t * 1.3); s = .45; }
    u.uDis.value = clamp((t - s) / (end - s), 0, 1); const d = u.uDis.value; if (d > 0 && d < .85) { const c = this.bone('chest', t1); if (h === 'petal') { if (R() < .8) fx.petals(c, 3, .35); } else if (h === 'burn' || h === 'dawn') { fx.embers(c, 1, h === 'dawn' ? 0xffd090 : 0xff7a2a); fx.ash(t1.set(this.x, this.y + this.g + .1, this.z), 1.2); } else if (R() < .6) fx.embers(c, 1, u.uDisC.value.getHex(), .5); }
    if (t > .5) this.mesh.castShadow = false; if (t > end) this.free();
  }
  free() { this.gone = true; this.root.visible = false; (POOL[this.kind] ||= []).push(this); }
  update(dt, now) {
    if (this.gone) return; const u = this.u, W = this.w, K = this.K, fx = W.fx; const stopped = W.stopped() && !this.dead; u.uFrz.value += ((stopped ? 1 : 0) - u.uFrz.value) * .2; if (stopped) { u.uHit.value *= .9; return; }
    if (this.pend && !this.dead) { const o = this.pendO, d = this.pend; this.pend = 0; W.on('resolve', this, d, o); if (this.dead) return; }
    this.t += dt; this.age += dt; this.hitF *= Math.exp(-dt * 9); u.uHit.value = this.hitF; if (u.uFade.value < 1 && !this.dead) u.uFade.value = Math.min(1, u.uFade.value + dt * 1.4); const fr = Math.exp(-dt * 5); this.x += this.vx * dt; this.z += this.vz * dt; this.vx *= fr; this.vz *= fr; if (this.vy || this.y > 0) { this.y += this.vy * dt; this.vy -= 11 * dt; if (this.y < 0 && this.st !== 'rise') { this.y = 0; this.vy = 0; this.spin = 0; } }
    if (this.burn > 0 && !this.dead) { this.burn -= dt; this.burnT += dt; u.uChar.value = Math.min(.55, u.uChar.value + dt * .4); if (R() < .7) { this.bone(R() < .5 ? 'chest' : 'spine', t1); fx.p.add({ k: 1, x: t1.x + (R() - .5) * .4, y: t1.y + (R() - .5) * .7, z: t1.z + .1, vx: 0, vy: 1.3, vz: 0, s0: .22, s1: .06, life: .42, c: 0xff6a1a, e: 1.4, r: (R() - .5) * .5 }); } if (this.burnT > .4) { this.burnT = 0; W.on('burn', this, this.tick); } }
    if (this.dead) { this._dying(dt); this.mixer.update(dt); this._place(dt); return; }
    const reach = K.range || 1.75, d = this.dist, ang = Math.atan2(-this.x, -this.z); let face = ang;
    switch (this.st) {
      case 'rise': this.y = Math.min(0, this.y + dt * 1.45); if (R() < .35) fx.dirt(t1.set(this.x, this.g, this.z), .4); if (this.y >= 0) { this.st = 'come'; this.play('walk'); } break;
      case 'stagger': this.stag -= dt; if (this.stag <= 0) { this.st = 'come'; this.play('walk'); } break;
      case 'stun': this.stag -= dt; if (this.stag <= 0) { this.st = 'come'; this.play('walk', .3); W.on('bossUp', this); } break;
      case 'roar': if (this.t > 2.4) { this.st = 'come'; this.play('walk', .3); } break;
      case 'come': {
        if (d > reach) {
          const g = (this.model.info.walk || 1) * K.pace * this.speed; this.A.walk.timeScale = K.pace * this.speed; const tx = this.lane * reach, tz = -Math.sqrt(Math.max(.4, reach * reach - tx * tx)), k = Math.hypot(tx - this.x, tz - this.z) || 1; face = Math.atan2(tx - this.x, tz - this.z); this.x += (tx - this.x) / k * g * this.scale * dt; this.z += (tz - this.z) / k * g * this.scale * dt; this.play('walk');
          if (K.blink && (this.blinkT -= dt) < 0 && d > 3.5) { this.blinkT = K.blink * (.8 + R() * .5); fx.miasma(this.center(t1), 6); this.x += (this.x > 0 ? -1 : 1) * (1.2 + R() * 1.4); this.z += .7; fx.miasma(this.center(t1), 6); u.uFade.value = .15; W.on('blink', this); }
          if (K.boss) { this.cd -= dt; if (this.cd < 0 && d > reach + 1.5) this._attack('throw'); }
        } else { this.play('idle'); this.cd -= dt; if (this.cd < 0 && W.mayAttack(this)) this._attack(K.boss && R() < .3 ? 'throw' : 'attack'); }
        this.moan -= dt; if (this.moan < 0) { this.moan = 4 + R() * 8; W.on('moan', this); } break;
      }
      case 'attack': {
        const a = this.atk; a.t += dt * a.rate; this.A[a.n].timeScale = a.rate; if (a.n === 'attack' && !K.range || K.boss && a.n === 'attack') { u.uEye.value = 1 + 2.2 * clamp(a.t / a.hit, 0, 1); }
        if (!a.done && a.t >= a.hit) { a.done = true; W.on(a.n === 'throw' || this.kind === 'spitter' ? 'shoot' : 'strike', this); } if (a.t >= a.end) { this.atk = null; this.st = 'come'; u.uEye.value = 1; this.cd = K.boss ? 1.3 + R() * 1.2 : K.range ? 2.6 + R() * 1.6 : .9 + R() * 1.3; this.play(d > reach ? 'walk' : 'idle'); } break;
      }
    }
    if (K.boss && R() < .4) { this.core(t1); fx.p.add({ k: 0, x: t1.x, y: t1.y, z: t1.z, s0: .30, s1: .1, life: .2, c: 0xff3a14, e: .9 + (this.st === 'stun' ? 1.4 : 0) }); }
    const da = Math.atan2(Math.sin(face - this.root.rotation.y), Math.cos(face - this.root.rotation.y)); this.root.rotation.y += da * Math.min(1, dt * 6); this.mixer.update(dt); this._place(dt);
  }
  _attack(n) { const c = this.model.clips[n], i = this.model.info, rate = this.K.boss ? 1 : this.w.pace; this.st = 'attack'; this.atk = { n, t: 0, rate, hit: n === 'throw' ? i.throwhit : i.hit, end: c.duration, done: false }; this.play(n, .1); this.w.on('windup', this); }
  roar() { this.st = 'roar'; this.t = 0; this.play('roar', .2); }
  _place() { const g = this.g = this.w.ground(this.x, this.z); this.root.position.set(this.x, this.y + g, this.z); }
}
