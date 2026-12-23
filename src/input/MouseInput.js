// カメラが無い時の遊び方。手の認識と同じ形の状態と出来事を作る
import { emptyHand } from './GestureEngine.js';
import { handPoints, mixPose } from './handPose.js';
const BTN = { right: 0, left: 2 };
export class MouseInput {
  constructor(el) {
    this.mouse = true; this.left = emptyHand('left'); this.right = emptyHand('right'); this.two = { clap: false, summon: false, sign: null }; this.ev = []; this.a = { x: 0, y: 0 }; this.v = { x: 0, y: 0 }; this.down = { left: false, right: false }; this.t0 = { left: 0, right: 0 }; this.mix = { left: 0, right: 0 }; this.act = { left: 0, right: 0 }; this.rep = { left: 0, right: 0 }; this.chars = { left: 'flame_colonel', right: 'flame_colonel' }; this.on = false; this.flip = 1; this.swg = [0, 0];
    const mv = (e) => { const x = e.clientX / innerWidth * 2 - 1, y = 1 - e.clientY / innerHeight * 2; this.raw = { x, y }; if (e.pointerType === 'touch' && e.type === 'pointerdown') { this.a = { x, y }; this.v = { x: 0, y: 0 }; } };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerdown', (e) => { if (!this.on) return; mv(e); this.touch = e.pointerType === 'touch'; if (this.touch) { (this.ids ||= new Map()).set(e.pointerId, this.ids.size ? 'left' : 'right'); this._press(this.ids.get(e.pointerId)); } else for (const s in BTN) if (BTN[s] === e.button) this._press(s); }); const up = (e) => { const s = this.ids?.get(e.pointerId); if (s) { this.ids.delete(e.pointerId); if (this.on) this._release(s); } }; addEventListener('pointercancel', up); addEventListener('pointerup', (e) => { up(e); if (!this.on || e.pointerType === 'touch') return; for (const s in BTN) if (BTN[s] === e.button) this._release(s); }); el.addEventListener('contextmenu', (e) => this.on && e.preventDefault());
    addEventListener('keydown', (e) => { if (!this.on || e.repeat) return; const k = { Digit1: 'dog', Digit2: 'bird', Digit3: 'toad' }[e.code]; if (k) this.sign(k); });
  }
  sign(k) { this._emit('sign', null, { sign: k }); this.two.sign = k; setTimeout(() => (this.two.sign = null), 500); }
  _emit(type, slot, x = {}) { this.ev.push({ type, slot, t: performance.now(), aim: { ...this.a }, ...x }); }
  _press(s) { const c = this.chars[s]; this.down[s] = true; this.t0[s] = performance.now(); this.act[s] = 1; if (c === 'martial_artist' || c === 'shadow_user') { this._emit('punch', s, { power: .6 }); this.rep[s] = performance.now(); } if (c === 'sword_kirito' && !this.touch) { const sp = Math.hypot(this.v.x, this.v.y); let d = { x: this.v.x / sp, y: this.v.y / sp }; if (sp < .8) { this.flip *= -1; const a = [-.62, -2.5, 0, 3.14, -1.57][this.swg[0]++ % 5]; d = { x: Math.cos(a), y: Math.sin(a) }; } this._emit('swing', s, { dir: d, speed: Math.max(1.6, Math.min(3, sp * .4)) }); this.kick = { s, d, t: 0 }; } }
  _release(s) { if (!this.down[s]) return; this.down[s] = false; if (this.chars[s] === 'flame_colonel') this._emit('snap', s, { charge: this.charge(s) }); }
  charge(s) { return Math.min(1, Math.max(0, (performance.now() - this.t0[s] - 160) / 900)); }
  drain() { const e = this.ev; this.ev = []; return e; }
  aimAt() { return { ...this.a }; }
  advice() { return null; }
  update(dt) {
    const r = this.raw || this.a, k = 1 - Math.exp(-dt * 40), ox = this.a.x, oy = this.a.y; this.a.x += (r.x - ox) * k; this.a.y += (r.y - oy) * k; const f = 1 - Math.exp(-dt * 16); this.v.x += ((this.a.x - ox) / dt - this.v.x) * f; this.v.y += ((this.a.y - oy) / dt - this.v.y) * f; const now = performance.now();
    if (this.kick && (this.kick.t += dt) > .28) this.kick = null;
    for (const s of ['left', 'right']) {
      const h = this[s], c = this.chars[s], d = this.down[s]; h.present = true; h.aim = this.a; h.speed = Math.hypot(this.v.x, this.v.y) * .30; if (d && c === 'martial_artist' && now - this.rep[s] > 190) { this.rep[s] = now; this._emit('punch', s, { power: .45 }); this.act[s] = 1; } if (d && c === 'shadow_user' && now - this.rep[s] > 340) { this.rep[s] = now; this._emit('punch', s, { power: .5 }); this.act[s] = 1; }
      if (d && this.touch && c === 'sword_kirito') { const sp = Math.hypot(this.v.x, this.v.y); if (sp > 2.2 && now - this.rep[s] > 230) { this.rep[s] = now; const v = { x: this.v.x / sp, y: this.v.y / sp }; this._emit('swing', s, { dir: v, speed: Math.min(3, sp * .4) }); this.kick = { s, d: v, t: 0 }; } }
      h.primed = d && c === 'flame_colonel'; h.charge = h.primed ? this.charge(s) : 0; h.open = c === 'pink_alchemist' && d; h.fist = c === 'pink_alchemist' && !d; h.point = false; this.act[s] = Math.max(0, this.act[s] - dt * 5); const m = this.mix[s] += ((d ? 1 : 0) - this.mix[s]) * (1 - Math.exp(-dt * 26)); let p, rot = [-.25, 0, 0]; const sd = s === 'left';
      if (c === 'flame_colonel') { p = mixPose('relaxed', 'snapReady', m); rot = [-.15, -.35, .1]; } else if (c === 'pink_alchemist') { p = mixPose('fist', 'open', m); rot = [-.35 + .2 * m, 0, .08]; } else if (c === 'martial_artist') { p = mixPose('fist', 'fist', 0); rot = [-.9 - .5 * this.act[s], 0, .2]; } else if (c === 'sword_kirito' && !this.touch) { p = mixPose('grip', 'grip', 0); const q = this.kick?.s === s ? Math.sin(this.kick.t / .28 * 3.14) : 0; rot = [-.5 - .5 * q, 0, -.2 - (this.kick ? this.kick.d.x : 0) * q]; } else { p = mixPose('relaxed', 'fist', this.act[s]); rot = [-.4 - .6 * this.act[s], 0, .1]; } h.hint = p.s; h.world = handPoints({ ...p, rot, left: sd }).map((a) => ({ x: -a[0], y: -a[1], z: a[2] }));
    }
  }
}
