// 遊びの規則。入力の出来事を技に変え、当たり・得点・奥義・防御を裁く
import * as THREE from 'three';
import { Enemy, KINDS } from './Enemy.js';
import { Director, START, WAVES } from './Director.js';
import { at, level } from './Course.js';
import { Shikigami } from './Shikigami.js';
import { getUltimate, chantMatch } from './Spells.js';
import { P } from '../render/Particles.js';
import { GLOW } from '../render/HandRig.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, clamp = THREE.MathUtils.clamp, t1 = V(), t2 = V(), t3 = V(), UP = V(0, 1, 0), ray = new THREE.Raycaster(), n2 = new THREE.Vector2(), SLOTS = ['left', 'right'];
export class Game {
  constructor({ stage, post, fx, audio, ui, models, hands }) { Object.assign(this, { stage, post, fx, audio, ui, models, hands }); this.scene = stage.scene; this.cam = stage.camera; this.enemies = []; this.shots = []; this.foe = []; this.timers = []; this.uT = stage.u.uT; this.chars = { left: 'flame_colonel', right: 'flame_colonel' }; this.shiki = new Shikigami(this); this.running = false; this.tut = null; this.hp = 100; this.assist = 1; this._reset('timed'); }
  _reset(mode) {
    Object.assign(this, { mode, t: 0, hp: 100, score: 0, combo: 0, comboT: 0, comboMax: 0, kills: 0, waves: 0, parries: 0, swats: 0, heads: 0, shotsN: 0, hitsN: 0, taken: 0, bossKill: 0, gauge: 0, ult: null, stopT: 0, slow: 1, slowT: 0, tstop: 0, inv: 0, over: null, bossE: null, pace: 1, multi: 0, breath: 0, stopAt: -9, step: 0, pace0: 0 }); this.souls = []; this.hand = { left: this._h(), right: this._h() }; this.timers = []; this.dir = new Director(mode);
    for (const e of this.enemies) if (!e.gone) e.free(); this.enemies = []; for (const s of [...this.shots, ...this.foe]) this._drop(s); this.shots = []; this.foe = []; this.shiki.clear(); this.fx.clear(); this.stage.dawn = 0; this.stage.blood = 0; this.post.hurt = 0; this.post.stop = 0; this.post.U.stR.value = 0; this.post.U.focus.value = 0;
  }
  _h() { return { cd: 0, ki: 1, burst: 0, rush: 0, rushT: 0, aim: { x: 0, y: 0 }, tgt: null, fast: -9, fastX: 0, fired: 0 }; }
  start(mode, tut = null, cont = null) { this._reset(mode); const D = this.dir; if (cont) { Object.assign(D, { i: cont.i - 1, loop: cont.loop, s: WAVES[cont.i].s - 9 }); this.score = cont.score; this.waves = cont.waves; } this.stage.travel(tut ? 2 : D.s); this.tut = tut; this.running = true; this.audio.music(tut ? 'calm' : 'play'); this.fx.clear(); }
  // ---- 道を進む ----
  /** 遊び手を道の s へ。目の前にあるものは、進んだ分だけ後ろへ流す */
  travel(s) {
    const a0 = this.stage.pose.a, M = this.stage.travel(s), yaw = a0 - this.stage.pose.a; for (const e of this.enemies) { t1.set(e.x, 0, e.z).applyMatrix4(M); e.x = t1.x; e.z = t1.z; e.root.rotation.y += yaw; e._place(); } for (const q of [...this.shots, ...this.foe]) { q.p.applyMatrix4(M); q.v.applyAxisAngle(UP, yaw); } for (const q of this.shiki.list) { t1.set(q.x, 0, q.z).applyMatrix4(M); q.x = t1.x; q.z = t1.z; } this.fx.shift(M, yaw);
  }
  walk(a, b) { this.audio.play('go'); const n = Math.round((b - a) / 7.5); for (let i = 1; i < n; i++) this.souls.push({ s: a + (b - a) * (i + .35 + R() * .3) / n + 3, lat: (i % 2 ? 1 : -1) * (.9 + R() * 1.9), y: 1.5 + R() * 1.1, t: R() * 9, p: V() }); if (n > 2) this.ui.call('進め', '人魂を祓うと命が戻る', '#9fd8ff'); }
  arrive(a, b) { this.ui.banner(a, b); this.audio.play('bell'); }
  /** 陣を倒し切った。速いほど点が増える */
  cleared(name, sec) { const n = Math.round(Math.max(0, 40 - sec) * 60 * this.mult / 10) * 10 + 800; this.score += n; this.hp = Math.min(100, this.hp + 6); this.ui.heal(); this.waves++; this.ui.call(`${name}、祓い`, `+${n.toLocaleString('ja-JP')}`, '#ffe08a'); this.audio.play('bloomOpen'); this.audio.play('full'); this.slowmo(.5, .5); }
  /** 明けない夜: 門をくぐると、また参道に立っている */
  again() { this.fx.clear(); this.post.U.ink.value = 1; this.stage.travel(START); this.ui.banner('明けない夜', `${this.dir.loop + 1}巡目`); this.audio.play('blink'); }
  _souls(dt) { for (const o of this.souls) { o.t += dt; const q = at(o.s, o.lat + Math.sin(o.t * 1.3) * .25); o.p.set(q.x, q.y + o.y + Math.sin(o.t * 2.1) * .15, q.z).applyMatrix4(this.stage.world.matrix); if (o.p.z > -.4 && o.s < this.dir.s + 1) o.gone = true; const d = -o.p.z; if (d < 34 && !o.gone) this.fx.soul(o.p, 1 + Math.min(1, d / 24) * .5, d < 14); } this.souls = this.souls.filter((o) => !o.gone); }
  /** 狙いの先の人魂を祓う */
  _soulHit(aim, r) { for (const o of this.souls) { if (o.gone || o.p.z > -.6 || o.p.z < -26) continue; const s = this._screen(o.p, {}), d = Math.hypot((s.x - aim.x) * this.cam.aspect, s.y - aim.y); if (d < r + .35 / Math.max(2, -o.p.z)) { o.gone = true; this.after(Math.min(.35, -o.p.z / 40), () => { this.fx.sparks(o.p, 18, 0x7fc8ff, 4); this.fx.impact(o.p, 0x7fc8ff, .5); this.audio.play('full'); this.hp = Math.min(100, this.hp + 4); this.gauge = Math.min(100, this.gauge + 5); this.score += 150; this.hitsN++; this.ui.heal(); this.ui.pop(o.p, '命 +4', '#9fd8ff'); }); return true; } } return false; }
  after(s, f) { this.timers.push({ t: s, f }); }
  // ---- Enemy から呼ばれるもの ----
  stopped() { return this.tstop > 0; }
  ground(x, z) { return this.stage.height(x, z); }
  mayAttack() { return !this.over && this.enemies.filter((e) => e.st === 'attack' && e.kind !== 'spitter').length < (this.dir.walking ? 1 : this.dir.i > 3 ? 5 : this.dir.i > 1 ? 4 : 3); }
  on(ev, e, d, o) {
    const pos = e.center?.(V());
    if (ev === 'moan') this.audio.play('moan', { pos, k: e.K.boss ? .5 : 1 }); else if (ev === 'blink') this.audio.play('blink', { pos });
    else if (ev === 'windup') { this.audio.play(e.K.boss ? 'bossWind' : 'wind', { pos }); }
    else if (ev === 'strike') this._strike(e); else if (ev === 'shoot') this._foeShot(e);
    else if (ev === 'burn') { if (!e.alive) return; const r = e.hit({ dmg: d, how: 'burn', part: 'body', heavy: true, push: 0, col: '#ff8a3a' }); if (r.killed) this._killed(e, r); }
    else if (ev === 'resolve') { const r = e.hit({ ...o, dmg: d, part: 'body', heavy: true }); this.fx.blood(pos, null, 1.4); if (r.killed) this._killed(e, r); }
    else if (ev === 'bossStun') { this.ui.call('核が開いた', '胸を狙え'); this.audio.play('stun', { pos }); } else if (ev === 'bossUp') { this.fx.wave(pos, .4); }
  }
  spawn(kind, o = {}) {
    const near = o.rise, z = o.z ?? (near ? -5.5 - R() * 7 : -15 - R() * 9), w = Math.min(near ? 4.6 : 8.5, Math.abs(z) * .55), x = o.x ?? (R() - .5) * 2 * w; const e = Enemy.get(kind, this.models[kind], this).spawn({ x, z, hp: 1, speed: 1, ...o }); e.lane = clamp((R() - .5) * 1.25, -.62, .62); this.enemies.push(e); if (near) { this.fx.dirt(t1.set(x, this.ground(x, z), z), 1.4); this.audio.play('rise', { pos: t1.clone() }); } return e;
  }
  spawnBoss(loop) { const e = this.spawn('lord', { x: 0, z: -30, hp: 1 + loop * .5 }); e.lane = 0; e.cd = 5; this.bossE = e; this.after(.3, () => { e.roar(); this.audio.play('roar'); this.audio.music('boss'); this.fx.shake(.8); this.fx.wave(e.head(V()), 1, .9); this.post.aber = .02; }); this.ui.boss(e); }
  // ---- 狙い ----
  _screen(p, o = {}) { t3.copy(p).project(this.cam); o.x = t3.x; o.y = t3.y; o.z = t3.z; return o; }
  /** 狙いの近くの敵を選ぶ。返り値 {e, p, part} */
  target(aim, r = .15) {
    let best = null, bd = 1e9; const a = this.cam.aspect; for (const e of this.enemies) { if (!e.alive || e.y < -1) continue; const near = clamp(2.6 / e.dist, .12, 1), pts = [['head', e.head(V())], ['body', e.center(V())]]; if (e.K.boss) pts.unshift(['core', e.core(V())]); for (const [part, p] of pts) { const s = this._screen(p); if (s.z > 1) continue; const d = Math.hypot((s.x - aim.x) * a, s.y - aim.y) - near * (part === 'body' ? .16 : .02) - (part === 'core' ? .05 : 0), g = d + e.dist * .0025; if (d < r * this.assist * (part === 'body' ? 1 : .8) && g < bd) { bd = g; best = { e, p, part }; } } }
    return best;
  }
  _ray(aim) { ray.setFromCamera(n2.set(aim.x, aim.y), this.cam); return ray.ray.direction.clone(); }
  _shot(slot, aim, sp, from) { const h = this.hands[slot], o = from || h.tip(V()); const g = this.target(aim), d = V(); if (g) { t1.copy(g.p); const T = o.distanceTo(t1) / sp; if (g.e.st === 'come') { t1.z += Math.min(1.2, T * 1.2) * (g.e.dist > 2.5 ? 1 : 0); } d.copy(t1).sub(o); } else d.copy(this.cam.position).addScaledVector(this._ray(aim), 22).sub(o); return { o, d: d.normalize(), g }; }
  // ---- 技 ----
  handle(ev) {
    if (!this.running || this.over) return; const s = ev.slot, c = s && this.chars[s], h = s && this.hand[s]; this.tut?.event?.(ev, c);
    if (ev.type === 'clap' || ev.type === 'summon' || ev.type === 'pointhold') { this._ultPose(ev.type === 'pointhold' ? 'point' : ev.type); return; }
    if (this.ult) return;
    if (ev.type === 'sign') { if (SLOTS.some((q) => this.chars[q] === 'shadow_user')) { if (this.shiki.summon(ev.sign)) { this.ui.call({ dog: '玉犬', bird: '鵺', toad: '蝦蟇' }[ev.sign], '', '#8a6cff'); this.audio.play('summon'); this.tut?.did?.('sign'); } } return; }
    if (c === 'flame_colonel' && ev.type === 'snap') this.fire(s, ev.aim, ev.charge); else if (c === 'sword_kirito' && ev.type === 'swing') this.slash(s, ev); else if (c === 'martial_artist' && ev.type === 'punch') this.punch(s, ev.aim, ev.power); else if (c === 'shadow_user' && ev.type === 'punch') this.spike(s, ev.aim);
  }
  fire(s, aim, ch = 0) {
    const h = this.hand[s]; if (h.cd > 0) return; h.cd = .16; this.shotsN++; this._soulHit(aim, .13 + ch * .1); const r = .13 + ch * .17, { o, d } = this._shot(s, aim, 34); this.fx.snapSpark(o); this.audio.play('snap', { k: ch }); this.audio.play('flame', { k: ch }); this.hands[s].punch(0, .25, .9 + ch); this.hands[s].snap(); const f = this.fx.fireball(o, r); this.shots.push({ kind: 'fire', p: o.clone(), v: d.multiplyScalar(34), r: r + .16, life: 1.5, ch, f, s }); this.fx.shake(.05 + ch * .12); this.tut?.did?.('fire', ch);
  }
  bolt(s, aim, big) {
    this._soulHit(aim, .12);
    const sp = 24, h = this.hands[s], o = h.tip(V(), 'middle0'); const { d, g } = this._shot(s, aim, sp, o); this.shotsN++; const sd = V(R() - .5, R() - .3, 0).multiplyScalar(big ? .5 : .16); this.shots.push({ kind: 'bolt', p: o.clone(), v: d.clone().add(sd).normalize().multiplyScalar(sp), r: big ? .32 : .2, life: 1.4, big, f: this.fx.bolt(o, big ? 1 : 0), g, s, t: 0 }); if (!this.hand[s].circ || this.hand[s].circ < this.t) { this.hand[s].circ = this.t + .42; this.fx.circle(o.clone().addScaledVector(d, .16), d, 0xff5aa8, .075, .55); } this.audio.play('bolt', { k: big ? 1 : 0 }); this.tut?.did?.('bolt');
  }
  punch(s, aim, pw = .5) {
    const h = this.hand[s]; if (h.cd > 0) return; h.cd = .09; this._soulHit(aim, .16); h.rush = Math.min(8, h.rush + 1); h.rushT = .75; const n = h.rush > 3 ? 2 : 1; this.audio.play('punch', { k: pw, n: h.rush }); this.hands[s].punch(0, .1, -2.6); this.tut?.did?.('punch');
    for (let i = 0; i < n; i++) this.after(i * .06, () => { const { o, d, g } = this._shot(s, i ? { x: aim.x + (R() - .5) * .14, y: aim.y + (R() - .5) * .14 } : aim, 28); this.shotsN++; this.fx.fist(o.clone().addScaledVector(d, .25), d, pw); let hit = null, bd = 11; for (const e of this.enemies) { if (!e.alive) continue; e.center(t1); const l = t2.copy(t1).sub(o).dot(d); if (l < 0 || l > bd) continue; if (t2.copy(o).addScaledVector(d, l).distanceTo(t1) < .75 + e.K.r * e.scale) { bd = l; hit = e; } } this._cutFoe(o, d, 6, .8);
      if (hit) { const p = o.clone().addScaledVector(d, Math.min(bd, hit.dist - .3)), part = g?.e === hit ? g.part : 'body'; this.after(.07, () => this._hit(hit, { dmg: 34 + 26 * pw, point: p, dir: d, how: 'punch', part, heavy: true, push: 3.2, col: '#8affe0' })); } });
  }
  slash(s, ev) {
    const h = this.hand[s]; if (h.cd > 0) return; h.cd = .2; this._soulHit(ev.aim, .30); const ang = Math.atan2(ev.dir.y, ev.dir.x), ver = Math.abs(ev.dir.y), aim = { x: ev.aim.x * .7, y: ev.aim.y * .5 }; const g = this.target(aim, .34), o = this.cam.position.clone().addScaledVector(this._ray(aim), 1.1), d = g ? g.p.clone().sub(o).normalize() : this._ray(aim); d.y = Math.max(d.y, -.12); this.shotsN++; this.hands[s].punch(ev.dir.x * 1.4, ev.dir.y * 1.4, -.8);
    const w = 3.1 - ver * .9; this.fx.slash(o, d, ang, 0x58c8ff, w); this.audio.play('slash', { k: ev.speed }); this.fx.shake(.06); this.shots.push({ kind: 'slash', p: o.clone(), v: d.clone().multiplyScalar(21), r: .2, life: .62, ang, w: w * .56, ver, hit: new Set(), slip: ev.dir.x, s }); this.tut?.did?.('slash', ver);
  }
  spike(s, aim) { const h = this.hand[s]; if (h.cd > 0) return; h.cd = .2; this._soulHit(aim, .15); const { o, d, g } = this._shot(s, aim, 30); this.shotsN++; this.audio.play('spike'); this.hands[s].punch(0, 0, -2); this.shots.push({ kind: 'spike', p: o.clone(), v: d.multiplyScalar(30), r: .26, life: .34, s, part: g?.part }); this.tut?.did?.('spike'); }
  // ---- 当たり ----
  _hit(e, o) {
    if (!e.alive) return null; this.hitsN++; const mk = e.marked; if (mk && o.how !== 'petal') { e.marked = 0; this._bloom(e, mk); if (!e.alive) return null; } const r = e.hit(o); if (r.blocked) { this.fx.clank(o.point); this.audio.play('clank', { pos: o.point }); if (this.breath - (e.hardT || -9) > .7) { e.hardT = this.breath; this.ui.pop(o.point, '硬い', '#ffd9a0'); } }
    else { this.fx.blood(o.point, o.dir, r.head ? 1.6 : 1); this.audio.play(r.core ? 'core' : r.head ? 'crit' : 'hit', { pos: o.point }); if (r.core) this.fx.explode(o.point, .25); if (o.how === 'punch') this.fx.impact(o.point, 0x8affe0, .8 + (o.dmg > 60 ? .3 : 0)); if (o.how === 'slash') this.fx.cutLine(o.point, o.ang, 0x9fe0ff, 2.4); }
    if (r.stopped) { this.fx.impact(o.point, 0x8affe0, .4); return r; } if (r.killed) this._killed(e, r, o); else { this._stop(r.head || o.heavy ? .045 : .016); this.gauge = Math.min(100, this.gauge + (e.K.boss ? .7 : .7)); } return r;
  }
  _killed(e, r = {}, o = {}) {
    this.kills++; this.combo++; this.comboT = 3.4; this.comboMax = Math.max(this.comboMax, this.combo); if (r.head) this.heads++; const pts = Math.round(e.K.score * this.mult * (r.head ? 1.5 : 1)); this.score += pts; this.gauge = Math.min(100, this.gauge + (this.tstop > 0 ? 2 : e.K.boss ? 50 : 5)); this.ui.pop(e.head(V()), `${pts}`, r.head ? '#ffe08a' : '#ede6d6', r.head ? '頭' : ''); this.audio.play('kill', { pos: e.center(V()), n: this.combo }); this._stop(r.head ? .08 : .045); this.tut?.did?.('kill');
    const t = performance.now(); this.multi = t - (this.lastKill || 0) < 420 ? this.multi + 1 : 1; this.lastKill = t; if (this.multi === 3) { this.ui.call('三連', '', '#ffe08a'); this.slowmo(.45, .5); } if (this.multi === 6) this.ui.call('百鬼払い', '', '#ffe08a');
    if (e.K.boss) { this.bossKill++; this.bossE = null; this.ui.boss(null); this.slowmo(.25, 2.4); this.fx.shake(1); this.audio.play('bossDie'); this.audio.music('play'); this.post.wave(.5, .5, 1, .7); this.flash('#ffb060', 1.2); this.ui.call('山門の主、討伐', `+${pts}`, '#ffe08a'); this.after(.2, () => { for (const q of this.enemies) if (q.alive) this._hit(q, { dmg: 999, point: q.center(V()), how: 'burn', part: 'body', heavy: true }); }); }
  }
  get mult() { return 1 + Math.min(3, Math.floor(this.combo / 5) * .5); }
  _bloom(e, n) { const p = e.center(V()); this.fx.petals(p, 14 + n * 5, .7 + n * .16); this.audio.play('bloom', { pos: p, k: n / 5 }); this.fx.wave(p, .2 + n * .06); for (const q of [...this.enemies]) if (q.alive && q.center(t1).distanceTo(p) < 1 + n * .28) { const r = q.hit({ dmg: 16 * n, point: p, how: 'petal', part: 'body', heavy: n > 3, col: '#ff8ac0' }); if (r.killed) this._killed(q, r); } }
  blast(p, rad, dmg, o) { for (const e of [...this.enemies]) { if (!e.alive) continue; const d = e.center(t1).distanceTo(p) - e.K.r * e.scale; if (d > rad) continue; const k = 1 - .55 * clamp(d / rad, 0, 1), dir = t2.set(e.x - p.x, 0, e.z - p.z).normalize().clone(); this._hit(e, { dmg: dmg * k, point: e.center(V()), dir, part: 'body', ...o }); } }
  /** 打撃の止め。連打で時間が止まり続けないよう、間を空けた一撃だけ深く止める */
  _stop(s) { const g = this.breath - (this.stopAt ?? -9); if (g < .10) return; this.stopAt = this.breath; this.stopT = Math.max(this.stopT, s * Math.min(1, .25 + g * 1.3)); }
  flash(c, k) { this.fx.flash(c, k); }
  slowmo(k, s) { this.slow = k; this.slowT = s; }
  _drop(s) { s.f?.end?.(); if (s.m) { this.scene.remove(s.m); } }
  _shots(dt) {
    for (const s of this.shots) {
      s.life -= dt; s.t = (s.t || 0) + dt; if (s.kind === 'bolt' && s.g?.e.alive && s.t > .05) { const q = s.g.part === 'head' ? s.g.e.head(t1) : s.g.part === 'core' ? s.g.e.core(t1) : s.g.e.center(t1); t2.copy(q).sub(s.p).normalize().multiplyScalar(24); s.v.lerp(t2, 1 - Math.exp(-dt * 11)); }
      const st = Math.max(1, Math.ceil(s.v.length() * dt / .28)); for (let i = 0; i < st && s.life > 0; i++) {
        s.p.addScaledVector(s.v, dt / st);
        if (s.kind === 'slash') { t1.copy(s.v).normalize(); for (const e of [...this.enemies]) { if (!e.alive || s.hit.has(e)) continue; const dz = Math.abs(e.z + this.K0(e) - s.p.z), dx = e.x - s.p.x, y0 = e.y + e.g, dy = clamp(s.p.y, y0 + .2, y0 + e.K.h * e.scale) - s.p.y; const al = Math.abs(dx * Math.cos(s.ang) + dy * Math.sin(s.ang)), ac = Math.abs(-dx * Math.sin(s.ang) + dy * Math.cos(s.ang)); if (dz < .5 && al < s.w + e.K.r * e.scale && ac < .22 + e.K.r * e.scale) { s.hit.add(e); const y = clamp(s.p.y + dx * Math.tan(clamp(s.ang > 1.57 ? s.ang - 3.1416 : s.ang < -1.57 ? s.ang + 3.1416 : s.ang, -1.1, 1.1)), y0 + .55, y0 + e.K.h * e.scale * .97), hd = e.head(V()), part = Math.abs(hd.y - y) < .16 * e.scale ? 'head' : e.K.boss && e.core(V()).distanceTo(t2.set(e.core(V()).x, y, e.core(V()).z)) < .4 ? 'core' : 'body'; this._hit(e, { dmg: (31 + s.ver * 48) * .74 ** (s.hit.size - 1), point: V(e.x, y, e.z + .15), dir: t1.clone(), how: 'slash', part, heavy: s.ver > .72, ang: s.ang, slip: s.slip, col: '#8fe0ff', push: 1.4 }); } } this._cutFoe(s.p, null, 0, s.w); continue; }
        for (const f of this.foe) if (!f.back && f.p.distanceTo(s.p) < f.r + s.r + .12) { this._popFoe(f); s.life = s.kind === 'fire' ? 0 : s.life; }
        for (const e of this.enemies) { const part = e.test(s.p, s.r); if (!part) continue; s.life = 0; const dir = s.v.clone().normalize();
          if (s.kind === 'bolt') { const r = this._hit(e, { dmg: s.big ? 22 : 11, point: s.p.clone(), dir, how: 'petal', part, push: .5, col: '#ff8ac0' }); this.fx.petals(s.p, s.big ? 12 : 5, s.big ? .6 : .32); if (r && !r.killed && e.alive) { e.marked = Math.min(5, e.marked + 1); if (e.marked >= 5) { e.marked = 0; this._bloom(e, 5); } } }
          else if (s.kind === 'spike') { this._hit(e, { dmg: 30, point: s.p.clone(), dir, how: 'shadow', part, heavy: true, push: 2, col: '#9a80ff' }); this.fx.ink(s.p, .8, .7); } else s.direct = { e, part }; break; }
        if (s.kind === 'fire' && s.p.y < 5.6 && s.p.y < this.ground(s.p.x, s.p.z) + .06) s.life = 0;
      }
      if (s.f?.o) s.f.o.position.copy(s.p); s.f?.trail?.(s.kind === 'bolt' ? { x: s.p.x, y: s.p.y, z: s.p.z, t: s.t } : dt); if (s.kind === 'spike') for (let i = 0; i < 3; i++) this.fx.p.add({ k: P.INK, x: s.p.x - s.v.x * i * .006, y: s.p.y - s.v.y * i * .006, z: s.p.z - s.v.z * i * .006, s0: .10, s1: .02, life: .22, c: 0x07050d });
      if (s.life <= 0 && s.kind === 'fire') { const k = s.ch; this.fx.explode(s.p, .28 + k * .8); this.audio.play('boom', { pos: s.p.clone(), k }); if (s.direct) this._hit(s.direct.e, { dmg: 26 + 86 * k, point: s.p.clone(), dir: s.v.clone().normalize(), how: 'burn', part: s.direct.part, heavy: k > .55, push: 1.4 + 2.5 * k, col: '#ffb060' }); this.blast(s.p, .6 + 1.9 * k, 15 + 74 * k, { how: 'burn', heavy: k > .55, push: 2 + 3 * k, col: '#ffb060' }); for (const e of this.enemies) if (e.alive && e.center(t1).distanceTo(s.p) < .8 + 1.8 * k) e.ignite(1.7 + k * 1.6, 4 + k * 5); }
      if (s.life <= 0) this._drop(s);
    } this.shots = this.shots.filter((s) => s.life > 0);
  }
  K0() { return .15; }
  // ---- 敵の弾 ----
  _foeShot(e) {
    const boss = e.K.boss, a = boss ? e.bone('handR', V()) : e.head(V()).add(t1.set(0, -.05, .25)), T = (boss ? 1.75 : 2.1) / (this.tut ? .72 : 1), tgt = V((R() - .5) * .42, 1.60 + (R() - .5) * .22, -.58), v = tgt.clone().sub(a).multiplyScalar(1 / T); const g0 = boss ? .9 : 1.5; v.y += .5 * g0 * T; const g = new THREE.Mesh(boss ? (this._rk ||= new THREE.DodecahedronGeometry(.34, 1)) : (this._cs ||= new THREE.SphereGeometry(.15, 14, 10)), boss ? new THREE.MeshStandardMaterial({ color: 0x3a3432, roughness: .9, emissive: 0xff3a10, emissiveIntensity: .35, flatShading: true }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 3.2, .35) })); g.position.copy(a); this.scene.add(g); this.foe.push({ p: a, v, m: g, r: boss ? .4 : .22, t: 0, T, g: g0, boss, from: e, dmg: e.K.dmg * (boss ? .8 : 1) }); this.audio.play(boss ? 'throw' : 'spit', { pos: a.clone() });
  }
  _popFoe(f) { f.t = 99; this.fx.sparks(f.p, 16, f.boss ? 0xff8a4a : 0x8aff6a, 5); this.fx.impact(f.p, f.boss ? 0xffa060 : 0x9aff7a, .5); this.audio.play('swat', { pos: f.p.clone() }); this.score += 60; }
  _cutFoe(o, d, len, r) { for (const f of this.foe) { if (f.back || f.t > 90) continue; const p = d ? t2.copy(o).addScaledVector(d, clamp(t3.copy(f.p).sub(o).dot(d), 0, len)) : o; if (p.distanceTo(f.p) < r + f.r) this._popFoe(f); } }
  _foe(dt, inp) {
    for (const f of this.foe) {
      if (f.t > 90) continue; f.t += dt; const g = f.back ? 0 : f.g; f.p.addScaledVector(f.v, dt); f.v.y -= g * dt; f.m.position.copy(f.p); f.m.rotation.x += dt * 5; const c = f.boss ? 0xff5a20 : 0x7aff4a; this.fx.p.add({ k: P.SMOKE, x: f.p.x, y: f.p.y, z: f.p.z, s0: f.r * .9, s1: f.r * 2, life: .5, c: f.boss ? 0x2a1a14 : 0x16300c, a: .5 }); this.fx.p.add({ k: P.GLOW, x: f.p.x, y: f.p.y, z: f.p.z, s0: f.r * 2.4, s1: .05, life: .14, c, e: 1.3 });
      if (f.back) { const e = f.from; if (e.alive) { t1.copy(e.center(t2)).sub(f.p); if (t1.length() < .8) { this.fx.explode(f.p, .5); this._hit(e, { dmg: f.boss ? 230 : 120, point: f.p.clone(), dir: t1.normalize().clone(), how: 'burn', part: 'body', heavy: true, col: '#caff9a' }); f.t = 99; } else f.v.lerp(t1.normalize().multiplyScalar(26), .3); } if (f.t > 2.6) f.t = 99; continue; }
      // 本物の手で払う
      const k = f.t / f.T; if (k > .42) { const s = this._screen(f.p, {}); for (const q of SLOTS) { const h = inp[q]; if (!h.present) continue; const a = this.hand[q].aim, d = Math.hypot((s.x - a.x) * this.cam.aspect * .8, s.y - (a.y - .12)); if (d < (h.speed > .55 ? .52 : .24) + k * .12) { this._swat(f, q); break; } } } if (f.t > 90) continue;
      if (k >= 1 || f.p.z > -.6) { f.t = 99; if (f.boss) this.fx.explode(f.p, .3); this.fx.sparks(f.p, 20, c, 4); this._hurt(f.dmg, f.p); }
    } this.foe = this.foe.filter((f) => { if (f.t > 90) { this.scene.remove(f.m); return false; } return true; });
  }
  _swat(f, q) { f.back = true; f.t = 0; this.swats++; f.v.set(0, 2, -26); f.m.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(GLOW[this.chars[q]]).multiplyScalar(3) }); this.hands[q].punch((f.p.x > 0 ? 1 : -1) * 1.2, .8, -2.4); this.fx.impact(f.p, GLOW[this.chars[q]], .9); this.audio.play('swat', { pos: f.p.clone(), k: 1 }); this._stop(.09); this.gauge = Math.min(100, this.gauge + 12); this.score += Math.round(120 * this.mult); this.combo++; this.comboT = 3.4; this.ui.call('払い返し', '', '#caff9a'); this.tut?.did?.('swat'); }
  _strike(e) {
    if (this.over) return; const s = this._screen(e.center(V()), {}), now = this.t; for (const q of SLOTS) { const h = this.hand[q]; if (now - h.fast < (e.K.boss ? .42 : .30) && Math.abs(h.fastX - s.x) < (e.K.boss ? 1.1 : .62)) { this.parries++; e.parried(); const p = e.center(V()).lerp(this.cam.position, .45); this.fx.impact(p, 0xffe6a0, 1.3); this.fx.clank(p); this.audio.play('parry'); this.slowmo(.28, .42); this.gauge = Math.min(100, this.gauge + 18); this.hp = Math.min(100, this.hp + 3); this.score += Math.round(200 * this.mult); this.combo++; this.comboT = 3.4; this.ui.call('見切り', '', '#ffe08a'); this.fx.shake(.25); this.tut?.did?.('parry'); return; } }
    if (e.dist < (e.K.range || 1.75) + .8) { this._hurt(e.K.dmg, e.center(V())); if (e.K.boss) { this.fx.dirt(t1.set(e.x, 0, e.z + 1.8), 3); this.fx.wave(e.center(V()), .9); this.fx.shake(.9); this.audio.play('slam'); } }
  }
  _hurt(d, from) { if (!this.tut) d *= 1.08; if (this.inv > 0 || this.over || this.tut || this.tstop > 0) { if (this.tut) this.fx.shake(.3); return; } this.hp -= d; this.taken += d; this.dir.hurt(d); this.inv = .55; this.post.hurt = Math.min(1, .55 + d / 40); this.fx.shake(.4 + d / 40); this.post.aber = Math.max(this.post.aber, .02); this.audio.play('hurt'); if (this.combo >= 5) this.ui.lostCombo(); this.combo = 0; this.ui.hurt(this._screen(from, {}).x); if (this.hp <= 0) { this.hp = 0; this._end('dead'); } }
  _end(how) {
    this.over = how; this.overT = 0; this.ult && this._cancelUlt(); if (how === 'dead') { this.slowmo(.18, 3); this.audio.play('dead'); this.audio.music('off'); } else { this.audio.music('dawn'); this.audio.play('dawn'); this.tstop = 0; for (const f of this.foe) f.t = 99; const L = this.enemies.filter((e) => e.alive).sort((a, b) => a.z - b.z); L.forEach((e, i) => this.after(.7 + i * .1, () => { if (e.alive) { e.hp = 0; e.die({ how: 'dawn' }); this.fx.embers(e.center(V()), 16, 0xffd090, 1.2); } })); this.ui.banner('夜明け', '朝日が、屍を祓う。'); }
  }
  // ---- 奥義 ----
  get focus() { const u = getUltimate(this.chars.right), v = getUltimate(this.chars.left); return this._uSel === 'left' ? v : u; }
  _ultFor(pose) { for (const q of ['right', 'left']) { const u = getUltimate(this.chars[q]); if (u.startPose === pose) return u; } return null; }
  _ultPose(pose) { if (this.ult || this.gauge < 100 && !this.tut?.ult) return; const u = this._ultFor(pose); if (u) this.beginUlt(u, pose); }
  beginUlt(u = getUltimate(this.chars.right), pose = u.startPose) { if (this.ult || this.over || (this.gauge < 100 && !this.tut?.ult)) return; this.ult = { u, i: 0, k: 0, pose, seen: this.t, t: 0 }; this.gauge = 0; this.audio.play('ultStart'); this.ui.verse(this.ult); this.onChant?.(true); this.fx.wave(this.cam.position.clone().add(t1.set(0, -.1, -2)), .5, .8); }
  heard(text) { const c = this.ult; if (!c || c.t < .5) return; this.ui.heard(text); if (chantMatch(text, c.u.verses[c.i]).ok) this.nextVerse(); }
  nextVerse() { const c = this.ult; if (!c) return; c.i++; c.k = 0; c.t = 0; this.audio.play('verse', { n: c.i }); this.fx.wave(this.cam.position.clone().add(t1.set(0, -.1, -2)), .35, 1); if (c.i >= c.u.verses.length) { this.ult = null; this.onChant?.(false); this.ui.verse(null); this.cast(c.u); } else { this.onVerse?.(); this.ui.verse(c); } }
  _cancelUlt() { this.ult = null; this.onChant?.(false); this.ui.verse(null); this.post.U.focus.value = 0; }
  _ultUpdate(dt, inp) { const c = this.ult, f = this.post.U.focus; f.value += ((c ? .55 : 0) - f.value) * Math.min(1, dt * 5); if (!c) return; c.t += dt; const hold = c.pose === 'clap' ? inp.two?.clap : c.pose === 'summon' ? inp.two?.summon : c.pose === 'point' ? SLOTS.some((q) => inp[q].point) : true; if (hold || inp.mouse) { c.k += dt / (c.u.verses.length > 3 ? 1.15 : 1.7); if (c.k >= 1) this.nextVerse(); } this.ui.verseK(c.k, hold || inp.mouse); }
  cast(u) {
    this.audio.play('ultCast'); this.ui.cast(u); this.fx.shake(.8); this.post.aber = .03; this.flash(u.color, .9); this.tut?.did?.('ult'); const live = () => this.enemies.filter((e) => e.alive).sort((a, b) => b.z - a.z);
    if (u.effect === 'coffin') { live().forEach((e, i) => this.after(i * .05, () => { this.fx.coffin(t1.set(e.x, e.g, e.z), e.K.h * e.scale * 1.25, 1.35); this.audio.play('coffin', { pos: e.center(V()) }); e.stun(1.2); this.after(.95, () => { this._hit(e, { dmg: u.damage, point: e.center(V()), how: 'coffin', part: 'body', heavy: true, push: 0, col: '#b06bff' }); this.fx.impact(e.center(V()), 0xb06bff, 1.2); }); })); this.after(1.1, () => { this.post.wave(.5, .5, 1, .9); this.fx.shake(.9); this.audio.play('boom', { k: 1 }); }); }
    else if (u.effect === 'timestop') { this.tstop = u.durationMs / 1000; this.post.U.stR.value = 0; this.fx.dome(t1.set(0, 1, -1), 0x66ffd0, 30, 1.1); this.audio.play('timestop'); }
    else if (u.effect === 'mahoraga') { this.shiki.giant(u.durationMs / 1000); this.fx.papers(t1.set(1.9, 0, -4.4), 40, 2.2); }
    else if (u.effect === 'pillars') { const pts = live().slice(0, 14).map((e) => ({ x: e.x, z: e.z, e })); while (pts.length < 14) pts.push({ x: (R() - .5) * 11, z: -4 - R() * 16 }); pts.sort((a, b) => b.z - a.z).forEach((p, i) => this.after(.12 + i * .085, () => { const x = p.e?.x ?? p.x, z = p.e?.z ?? p.z, y = this.ground(x, z); this.fx.pillar(V(x, y, z), 1.1, 7.5, 1.5); this.audio.play('boom', { pos: V(x, 1, z), k: .7 }); this.fx.shake(.45); this.blast(V(x, y + 1, z), 1.5, u.damage, { how: 'burn', heavy: true, col: '#ffb060' }); })); }
    else if (u.effect === 'stars') { this.slowmo(.55, 1.7); for (let i = 0; i < 16; i++) this.after(.1 + i * .06, () => { const L = live(); const e = L.length && L[(R() * Math.min(L.length, 5)) | 0], a = (i * 2.4) % 3.14 - 1.57, p = e ? e.center(V()) : V((R() - .5) * 5, 1.4, -5); this.fx.cutLine(p, a, 0x58c8ff, 4.6, .42); this.fx.sparks(p, 12, 0x9fe8ff, 6); this.audio.play('slash', { k: 2, n: i }); if (e) this._hit(e, { dmg: u.damage, point: p, how: 'slash', part: 'body', heavy: true, ang: a, col: '#8fe0ff', push: .3 }); this.fx.shake(.18); }); }
  }
  // ---- 毎フレーム ----
  update(real, inp, now) {
    this.breath += real; if (this.stopT > 0) this.stopT -= real; if (this.slowT > 0 && (this.slowT -= real) <= 0) this.slow = 1; const k = this.stopT > 0 ? .04 : this.slow * (this.ult ? .32 : 1), dt = Math.min(.05, real) * k; this.dt = dt; if (!this.running) return dt;
    if (this.tstop > 0) { this.tstop -= real; const U = this.post.U; this.post.stop = 1; U.stR.value = Math.min(3, U.stR.value + real * 2.6); if (this.tstop <= 0) { this.post.stop = 0; this.audio.play('timego'); this.post.wave(.5, .5, 1, 1.4); this.fx.shake(.6); } }
    if (!this.over) { const w = this.tstop > 0 ? 0 : dt; this.t += w; this.inv -= dt; if (this.comboT > 0 && this.tstop <= 0 && (this.comboT -= dt) <= 0) this.combo = 0; if (!this.tut && w) { const D = this.dir, s0 = D.s, st0 = this.stage.s; D.update(dt, this); if (D.s > s0 && D.s !== st0) { this.travel(D.s); this._step(D, dt); } } this._souls(dt); this.post.U.ink.value += (0 - this.post.U.ink.value) * Math.min(1, real * 1.6); this.pace = 1 + Math.min(.3, this.dir.level * .14); this._hands(dt, real, inp, now); this._ultUpdate(real, inp); } else { this.overT += real; if (this.over === 'dawn') this.travel(this.stage.s + real * 1.5 * Math.min(1, this.overT * .5)); if (this.overT > (this.over === 'dead' ? 2.6 : 5.4) && this.running) { this.running = false; this.onEnd?.(this.result()); } }
    for (const q of this.timers) q.t -= dt; const due = this.timers.filter((q) => q.t <= 0); this.timers = this.timers.filter((q) => q.t > 0); due.forEach((q) => q.f());
    for (const e of this.enemies) e.update(dt, now); this._bowl(); this._separate(dt); this.enemies = this.enemies.filter((e) => !e.gone); this._shots(dt); if (this.tstop <= 0) this._foe(dt, inp); this.shiki.update(dt);
    const st = this.stage, goal = this.over === 'dawn' ? 1 : this.tut ? .12 : this.mode === 'timed' ? Math.max(0, this.dir.i + (this.dir.walking ? 0 : .5)) / 8 * .84 : .06 + .5 * this.dir.k; st.dawn += (goal - st.dawn) * Math.min(1, real * (this.over === 'dawn' ? .9 : .6)); st.blood += ((this.bossE?.alive ? 1 : 0) - st.blood) * Math.min(1, real * .8); this.post.U.dawn.value = THREE.MathUtils.smoothstep(st.dawn, .7, 1); this.post.hurt += ((this.hp < 30 && !this.over ? .30 + .10 * Math.sin(this.breath * 4) : this.over === 'dead' ? 1 : 0) - this.post.hurt) * Math.min(1, real * 2.4); return dt;
  }
  /** 足音と、頭の揺れの元になる歩み */
  _step(D, dt) { const a = this.step; this.step += dt * (1.2 + D.v * .42); if (Math.floor(this.step) !== Math.floor(a)) this.audio.play('step', { k: level(D.s + .5) !== level(D.s - .5) && D.i === 5 ? 1 : 0 }); }
  _hands(dt, real, inp, now) {
    for (const q of SLOTS) {
      const h = inp[q], H = this.hand[q], c = this.chars[q], rig = this.hands[q]; H.cd -= dt; if ((H.rushT -= dt) < 0) H.rush = 0; const a = inp.aimAt(q, now), g = h.present ? this.target(a) : null; H.tgt = g; if (g) { const s = this._screen(g.p, {}); a.x += (s.x - a.x) * .45; a.y += (s.y - a.y) * .45; } const f = 1 - Math.exp(-real * 30); H.aim.x += (a.x - H.aim.x) * f; H.aim.y += (a.y - H.aim.y) * f; if (h.speed > .75) { H.fast = this.t; H.fastX = H.aim.x; } rig.charge = 0; if (!h.present) continue;
      if (c === 'flame_colonel') { rig.charge = h.charge; if (h.primed) { rig.wake(.2); const p = rig.tip(V()); this.fx.prime(p, h.charge, 0xff8a30); if (h.charge > .98 && !H.full) { H.full = true; this.audio.play('full'); this.fx.light(p, 0xff8a30, 6, 8); } this.audio.hold('charge' + q, h.charge); } else { H.full = false; this.audio.hold('charge' + q, 0); } }
      if (c === 'pink_alchemist') { // 握って溜め、開いて咲かせる
        if (h.open && !this.ult) { if (H.burst) { H.burst = 0; for (let i = 0; i < 7; i++) this.after(i * .035, () => this.bolt(q, H.aim, true)); rig.punch(0, .3, 1.6); this.fx.circle(rig.tip(V(), 'middle0'), this._ray(H.aim), 0xff5aa8, .17, .7); this.audio.play('bloomOpen'); H.ki = Math.max(0, H.ki - .2); } if (H.ki > 0 && H.cd <= 0) { H.cd = .115; H.ki -= .034; this.bolt(q, H.aim, false); rig.punch(0, .03, .22); } if (H.ki <= 0 && !H.dry) { H.dry = true; this.audio.play('dry'); this.ui.call('握って溜める', '', '#ff8ac0'); } } else { H.ki = Math.min(1, H.ki + dt * (h.fist ? 1.25 : .30)); if (H.ki > .3) H.dry = false; if (h.fist && H.ki >= 1 && !H.burst) { H.burst = 1; this.audio.play('full'); } } rig.charge = H.burst ? 1 : h.open ? .35 * H.ki : H.ki * .4; }
      if (c === 'martial_artist') rig.charge = Math.min(1, H.rush / 5); if (c === 'sword_kirito') rig.charge = clamp(h.speed / 2.2, 0, 1); if (c === 'shadow_user') rig.charge = inp.two?.sign ? 1 : .15; if (this.ult) rig.charge = 1;
      if (h.point && c === 'martial_artist' && this.gauge >= 100) { if ((H.pt = (H.pt || 0) + real) > .35) { H.pt = 0; this._ultPose('point'); } } else H.pt = 0;
    }
  }
  _bowl() { for (const a of this.enemies) if (a.dead && a.how === 'punch' && a.t < .5 && !a.bowl) for (const b of this.enemies) if (b.alive && Math.hypot(a.x - b.x, a.z - b.z) < 1) { a.bowl = true; this._hit(b, { dmg: 60, point: b.center(V()), dir: a.kdir, how: 'punch', part: 'body', heavy: true, push: 3 }); break; } for (const a of this.enemies) if (!a.dead) a.bowl = false; }
  _separate(dt) { const L = this.enemies.filter((e) => e.alive); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], m = (a.K.r * a.scale + b.K.r * b.scale) * 1.25; let dx = a.x - b.x, dz = a.z - b.z; const d = Math.hypot(dx, dz) || .01; if (d < m) { const f = (m - d) / d * Math.min(1, dt * 7) * .5; if (!a.K.boss) { a.x += dx * f; a.z += dz * f * .5; } if (!b.K.boss) { b.x -= dx * f; b.z -= dz * f * .5; } } } }
  result() { const acc = this.shotsN ? Math.min(1, this.hitsN / this.shotsN) : 0, clear = this.over === 'dawn'; const bonus = clear ? Math.round(this.hp * 40) : 0; const score = this.score + bonus; const need = this.mode === 'timed' ? [92000, 74000, 42000, 14000] : [180000, 100000, 50000, 16000], rank = clear || this.mode === 'endless' ? ['極', '優', '良', '可', '未'][need.findIndex((n) => score >= n) < 0 ? 4 : need.findIndex((n) => score >= n)] : score >= need[2] ? '良' : score >= need[3] ? '可' : '未'; return { score, bonus, clear, rank, acc, kills: this.kills, heads: this.heads, parries: this.parries, swats: this.swats, comboMax: this.comboMax, waves: this.waves, loop: this.dir.loop, wave: Math.max(0, this.dir.i), boss: this.bossKill, survivedMs: this.t * 1000, mode: this.mode, chars: { ...this.chars }, hp: this.hp }; }
  stop() { this.running = false; this._cancelUlt(); this.audio.hold('chargeleft', 0); this.audio.hold('chargeright', 0); }
}
