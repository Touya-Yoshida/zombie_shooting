// 21 点の列から「どちらの手が・どこを狙い・何をしたか」を決める。
//  - 形は 3D の関節角で見る (手を傾けても判定が変わらない)
//  - 位置と速さは m で見る (カメラとの距離で効き方が変わらない)
//  - 見失っても BRIDGE の間は手を保ち、戻った瞬間に技を成立させる
import { OneEuro } from './OneEuro.js';
import { FINGERS } from './handPose.js';
const BRIDGE = 240, F = 1.2, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), TIPS = [8, 12, 16, 20], PALM = [0, 5, 9, 13, 17];
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z], len = (v) => Math.hypot(v[0], v[1], v[2]);
const ang = (a, b) => Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b) + 1e-9), -1, 1));

export function fingerExt(w, f) { // 1=まっすぐ 0=握る
  const j = FINGERS[f], s = [sub(w[j[0]], w[0]), sub(w[j[1]], w[j[0]]), sub(w[j[2]], w[j[1]]), sub(w[j[3]], w[j[2]])];
  if (f === 0) return clamp(1 - (ang(s[1], s[2]) + ang(s[2], s[3]) - .25) / 1.1) * clamp((len(sub(w[4], w[5])) / (len(sub(w[9], w[0])) + 1e-6) - .28) / .3);
  return clamp(1 - (ang(s[0], s[1]) * .5 + ang(s[1], s[2]) + ang(s[2], s[3]) * .6 - .55) / 1.55);
}
/** 画像と 3D の大きさの比 (画像の高さ / m)。手の向きによらない */
export function handScale(lm, w, asp) {
  let mx = 0, my = 0, wx = 0, wy = 0; for (let i = 0; i < 21; i++) { mx += lm[i].x * asp; my += lm[i].y; wx += w[i].x; wy += w[i].y; } mx /= 21; my /= 21; wx /= 21; wy /= 21;
  let a = 0, b = 0; for (let i = 0; i < 21; i++) { a += (lm[i].x * asp - mx) ** 2 + (lm[i].y - my) ** 2; b += (w[i].x - wx) ** 2 + (w[i].y - wy) ** 2; } return Math.sqrt(a / (b + 1e-9));
}
class Flag { // 揺れに強い on/off。証拠をためて、入る値と抜ける値を分ける
  constructor(on = .62, off = .36, tau = 45) { Object.assign(this, { on, off, tau, v: 0, s: false }); }
  push(x, dt) { this.v += (x - this.v) * (1 - Math.exp(-dt / this.tau)); if (!this.s && this.v > this.on) this.s = true; else if (this.s && this.v < this.off) this.s = false; return this.s; }
}
export const emptyHand = (slot) => ({ slot, present: false, ghost: false, aim: { x: slot === 'left' ? -.35 : .35, y: 0 }, vel: { x: 0, y: 0 }, pos: { x: .5, y: .5 }, depth: .55, speed: 0, charge: 0, primed: false, pose: 'none', open: false, fist: false, point: false, thumbUp: false, palmUp: 0, ext: [0, 0, 0, 0, 0], world: null, image: null });
class Track {
  constructor(slot) { this.slot = slot; this.reset(); }
  reset() {
    this.out = emptyHand(this.slot); this.f = new OneEuro(63, { min: 2.6, beta: 7 }); this.aimF = new OneEuro(2, { min: 1.15, beta: 2.4, d: 2 }); this.seen = -1e9; this.first = 0; this.hist = []; this.aimHist = []; this.scale = 0;
    this.F = { open: new Flag(), fist: new Flag(), point: new Flag(.66, .4, 55), thumb: new Flag(.6, .35, 70) }; this.pinch = { d: 1, open: .95, primed: false, since: 0 }; this.sw = { armed: true, t: 0, dir: null }; this.pu = { armed: true, t: 0 };
  }
}
export class GestureEngine {
  constructor() { this.t = { left: new Track('left'), right: new Track('right') }; this.events = []; this.two = { clap: false, summon: false, sign: null }; this._sign = { dog: new Flag(.7, .4, 90), bird: new Flag(.7, .4, 90), toad: new Flag(.7, .4, 90) }; this._clap = new Flag(.6, .3, 60); this._sum = new Flag(.7, .4, 90); this.region = { x0: .16, x1: .84, y0: .14, y1: .74 }; this.sensitivity = 1; this.last = 0; this.count = 0; this.period = 33; this.bridge = BRIDGE; }
  get left() { return this.t.left.out; } get right() { return this.t.right.out; }
  drain() { const e = this.events; this.events = []; return e; }
  _emit(type, tr, t, x = {}) { this.events.push({ type, slot: tr?.slot, t, ...x }); }

  push({ hands, t, aspect = 4 / 3 }) {
    const dt = clamp(t - (this.last || t - 33), 1, 600); this.last = t; this.period += (dt - this.period) * .15; this.bridge = Math.max(BRIDGE, this.period * 2.8); // 認識が遅い機械では、間が空いても同じ手とみなす
    const ok = hands.filter((h) => h.world && h.lm && h.score !== undefined).map((h) => ({ ...h, c: this._center(h.lm) }));
    // 同じ手の二重検出を落とす
    if (ok.length === 2 && ok[0].label === ok[1].label && Math.hypot((ok[0].c.x - ok[1].c.x) * aspect, ok[0].c.y - ok[1].c.y) < .06) ok.splice(ok[0].score >= ok[1].score ? 1 : 0, 1);
    this.count = ok.length; const pair = this._assign(ok, t, aspect);
    for (const s of ['left', 'right']) pair[s] ? this._hand(this.t[s], pair[s], t, aspect) : this._miss(this.t[s], t);
    this._pair(t, dt, aspect);
  }
  _center(lm) { let x = 0, y = 0; for (const i of PALM) { x += lm[i].x; y += lm[i].y; } return { x: x / 5, y: y / 5 }; }
  // 予測位置との近さを主、左右ラベルを従にして手を引き継ぐ。交差しても入れ替わらない
  _assign(h, t, asp) {
    const cost = (tr, x) => {
      const age = t - tr.seen, lab = x.label ? (x.label.toLowerCase() === tr.slot ? 0 : .22 * clamp((x.score - .5) * 2, .2)) : (x.c.x > .5) === (tr.slot === 'left') ? 0 : .1;
      if (age > Math.max(700, this.bridge * 2)) return .35 + lab * 2; const k = Math.min(age, 90) / 1000, o = tr.out; return Math.hypot((tr.raw.x + tr.rv.x * k - x.c.x) * asp, tr.raw.y + tr.rv.y * k - x.c.y) + lab * .8;
    };
    const { left: L, right: R } = this.t; if (!h.length) return {};
    if (h.length === 1) return cost(L, h[0]) < cost(R, h[0]) ? { left: h[0] } : { right: h[0] };
    const a = cost(L, h[0]) + cost(R, h[1]), b = cost(L, h[1]) + cost(R, h[0]); return a <= b ? { left: h[0], right: h[1] } : { left: h[1], right: h[0] };
  }
  _miss(tr, t) {
    const o = tr.out; if (!o.present) return; const age = t - tr.seen;
    if (age > this.bridge) { const aim = o.aim; tr.reset(); tr.out.aim = aim; this._emit('lost', tr, t); return; }
    o.ghost = true; o.speed *= .8; o.vel.x *= .7; o.vel.y *= .7;
  }
  _hand(tr, h, t, asp) {
    const o = tr.out, gap = t - tr.seen, fresh = gap > this.bridge; if (fresh) { const a = o.aim; tr.reset(); tr.out.aim = a; tr.first = t; return this._start(tr, h, t, asp); }
    const wasGhost = o.ghost; o.ghost = false; const dt = Math.max(1, gap) / 1000; tr.seen = t;
    const raw = new Float64Array(63); for (let i = 0; i < 21; i++) { raw[i * 3] = h.world[i].x; raw[i * 3 + 1] = h.world[i].y; raw[i * 3 + 2] = h.world[i].z; }
    const x = tr.f.push(raw, dt), w = tr.w; for (let i = 0; i < 21; i++) { w[i].x = x[i * 3]; w[i].y = x[i * 3 + 1]; w[i].z = x[i * 3 + 2]; } o.world = w; o.image = h.lm; o.label = h.label;
    // 位置・奥行き
    const sc = handScale(h.lm, h.world, asp); tr.scale += (sc - tr.scale) * (1 - Math.exp(-dt / .05)); o.depth = clamp(F / tr.scale, .15, 2.5);
    const c = h.c, p = { t, x: -(c.x - .5) * asp / tr.scale, y: -(c.y - .5) / tr.scale, z: o.depth }; tr.rv = { x: (c.x - tr.raw.x) / dt, y: (c.y - tr.raw.y) / dt }; tr.raw = c; o.pos = { x: 1 - c.x, y: c.y };
    tr.hist.push(p); while (tr.hist.length > 2 && t - tr.hist[0].t > 340) tr.hist.shift();
    const q = this._ago(tr.hist, t, 62), k = Math.max(.012, (t - q.t) / 1000), v = tr.v = { x: (p.x - q.x) / k, y: (p.y - q.y) / k, z: -(p.z - q.z) / k }; o.speed = Math.hypot(v.x, v.y); tr.wasGhost = wasGhost;
    // 指
    const e = o.ext = [0, 1, 2, 3, 4].map((f) => fingerExt(w, f)), d1 = dt * 1000, four = e.slice(1), mn = Math.min(...four), mx = Math.max(...four);
    o.open = tr.F.open.push(mn > .5 ? 1 : 0, d1); o.fist = tr.F.fist.push(mx < .42 ? 1 : 0, d1); o.point = tr.F.point.push(e[1] > .55 && Math.max(e[2], e[3], e[4]) < .45 ? 1 : 0, d1);
    const up = w[4].y < w[2].y - .018 && w[4].y < w[5].y; o.thumbUp = tr.F.thumb.push(up && Math.max(e[2], e[3], e[4]) < .75 ? 1 : 0, d1); o.palmUp = this._palmUp(w);
    o.pose = o.open ? 'open' : o.point ? 'point' : o.fist ? 'fist' : 'free';
    this._aim(tr, h, t, dt, asp, e); this._snap(tr, h, t, dt, asp); this._swing(tr, t, wasGhost); this._punch(tr, t);
  }
  _start(tr, h, t, asp) {
    const o = tr.out; tr.seen = t; tr.w = h.world.map((v) => ({ x: v.x, y: v.y, z: v.z })); tr.f.push(tr.w.flatMap((v) => [v.x, v.y, v.z]), .033); o.world = tr.w; o.image = h.lm; tr.scale = handScale(h.lm, h.world, asp); o.present = true; tr.raw = h.c; tr.rv = { x: 0, y: 0 }; tr.v = { x: 0, y: 0, z: 0 };
    o.pos = { x: 1 - h.c.x, y: h.c.y }; o.depth = F / tr.scale; o.ext = [0, 1, 2, 3, 4].map((f) => fingerExt(tr.w, f)); this._aim(tr, h, t, .033, asp, o.ext); this._emit('found', tr, t);
  }
  _ago(H, t, ms) { let r = H[0]; for (const p of H) if (t - p.t >= ms) r = p; return r; }
  _palmUp(w) { const s = len(sub(w[9], w[0])) || 1; return clamp(((w[5].y + w[9].y + w[13].y + w[17].y) - (w[8].y + w[12].y + w[16].y + w[20].y)) / 4 / s, -1.5, 1.5); }
  // 狙い: 指先でなく手のひらの骨を基準にする。指を鳴らしても握っても照準が跳ねない
  _aim(tr, h, t, dt, asp, e) {
    const o = tr.out, r = this.region, k = this.sensitivity, c = h.c, mx = (r.x0 + r.x1) / 2, my = (r.y0 + r.y1) / 2;
    const nx = clamp((1 - c.x - mx) / (r.x1 - r.x0) * 2 * k, -1.08, 1.08), ny = clamp(-(c.y - my) / (r.y1 - r.y0) * 2 * k, -1.08, 1.08);
    const f = tr.aimF.push([nx, ny], dt); o.aim = { x: f[0], y: f[1] }; o.vel = { x: tr.aimF.v[0], y: tr.aimF.v[1] }; o.aimT = t; tr.aimHist.push({ t, x: f[0], y: f[1] }); while (tr.aimHist.length > 2 && t - tr.aimHist[0].t > 420) tr.aimHist.shift();
  }
  /** 技を出した瞬間の手ぶれを避け、少し前の狙いを返す */
  _aimBefore(tr, t, ms) { const A = tr.aimHist.filter((a) => t - a.t >= ms * .5 && t - a.t <= ms * 1.9); if (!A.length) return { ...tr.out.aim }; let x = 0, y = 0; for (const a of A) { x += a.x; y += a.y; } return { x: x / A.length, y: y / A.length }; }
  /** 認識の合間を速度で補う */
  aimAt(slot, now) { const o = this.t[slot].out, k = clamp(now - (o.aimT || now), 0, 55) / 1000; return { x: clamp(o.aim.x + o.vel.x * k, -1.08, 1.08), y: clamp(o.aim.y + o.vel.y * k, -1.08, 1.08) }; }
  _snap(tr, h, t, dt, asp) {
    const o = tr.out, P = tr.pinch, w = h.world, L = h.lm, d2 = (a, b) => Math.hypot((L[a].x - L[b].x) * asp, L[a].y - L[b].y), palm3 = len(sub(w[9], w[0])) + 1e-6, d = .5 * len(sub(w[4], w[12])) / palm3 + .5 * Math.min(1.6, d2(4, 12) / (palm3 * tr.scale));
    const vd = (d - P.d) / dt; P.d = d; if (!P.primed) P.open += (clamp(d, .55, 1.3) - P.open) * (1 - Math.exp(-dt / 1.2));
    // 人の手の開き具合に合わせてしきい値を動かす
    const on = clamp(P.open * .46, .31, .46), off = on + .17;
    if (!P.primed) { if (d < on) { P.primed = true; P.since = t; P.min = d; } }
    else { P.min = Math.min(P.min, d); if (d > off || (d > on + .05 && vd > 2.6)) { const c = clamp((t - P.since - 160) / 900); P.primed = false; this._emit('snap', tr, t, { aim: this._aimBefore(tr, t, 110), charge: c }); } }
    o.primed = P.primed; o.charge = P.primed ? clamp((t - P.since - 160) / 900) : 0; o.pinch = clamp(1 - (d - on) / .5);
  }
  _swing(tr, t, wasGhost) {
    const S = tr.sw, v = tr.v, sp = tr.out.speed; if (S.dir) { const c = (v.x * S.dir.x + v.y * S.dir.y) / (sp + 1e-6); if (sp < .55 || c < -.25) { S.armed = true; S.dir = null; } }
    if (!S.armed || t - S.t < 170 || sp < (wasGhost ? .8 : 1.05)) return;
    const a = this._ago(tr.hist, t, 125), b = tr.hist[tr.hist.length - 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d < .105) return;
    if (v.z > sp * 1.25) return; // 突きは振りと区別する
    S.armed = false; S.t = t; S.dir = { x: dx / d, y: dy / d }; this._emit('swing', tr, t, { dir: S.dir, speed: sp, aim: this._aimBefore(tr, t, 50), from: { x: a.x, y: a.y } });
  }
  _punch(tr, t) {
    const S = tr.pu, v = tr.v, o = tr.out; if (!S.armed && (v.z < .12 || t - S.t > 420)) S.armed = true; if (!S.armed || t - S.t < 130 || Math.max(o.ext[2], o.ext[3], o.ext[4]) > .55) return;
    const a = this._ago(tr.hist, t, 125), b = tr.hist[tr.hist.length - 1], fz = a.z - b.z, side = Math.hypot(b.x - a.x, b.y - a.y);
    if ((v.z > .58 && fz > .042) || (v.z > .1 && side > .1 && o.speed > 1)) { S.armed = false; S.t = t; this._emit('punch', tr, t, { aim: this._aimBefore(tr, t, 60), power: clamp(Math.hypot(v.z, o.speed) / 2.2) }); }
  }
  _pair(t, dt, asp) {
    const L = this.t.left, R = this.t.right, l = L.out, r = R.out, T = this.two, both = l.present && r.present; let clap = 0, sum = 0; const S = { dog: 0, bird: 0, toad: 0 };
    if (both) {
      const s = (L.scale + R.scale) / 2, P = (o, i) => ({ x: -(o.image[i].x - .5) * asp / s, y: -(o.image[i].y - .5) / s }), D = (i, j) => { const a = P(l, i), b = P(r, j); return Math.hypot(a.x - b.x, a.y - b.y); };
      const mean = (o, I) => I.reduce((a, i) => { const p = P(o, i); return { x: a.x + p.x / I.length, y: a.y + p.y / I.length }; }, { x: 0, y: 0 }), pl = mean(l, PALM), pr = mean(r, PALM), palm = Math.hypot(pl.x - pr.x, pl.y - pr.y), tl = mean(l, TIPS), tr = mean(r, TIPS), tips = Math.hypot(tl.x - tr.x, tl.y - tr.y), wr = D(0, 0);
      const straight = (o) => Math.min(o.ext[1], o.ext[2], o.ext[3]) > .4, near = palm < .17; T.gap = palm; T.closing = palm < (T.prev ?? 9) + .01; T.prev = palm; T.lastBoth = t; T.straight = straight(l) && straight(r);
      if (T.straight && palm < .13) clap = 1; if (near && (l.ghost || r.ghost) && T.straight) clap = 1;
      if (l.fist && r.fist && (palm < .15 || Math.abs(l.palmUp - r.palmUp) > .7)) sum = 1;
      const upL = tl.y > pl.y + .05, upR = tr.y > pr.y + .05;
      if (tips < .075 && wr > tips + .05 && wr > .10 && !(T.straight && palm < .10)) S.toad = 1;
      else if (T.straight && upL && upR && palm < .30 && palm >= .10) S.bird = 1;
      else if (l.thumbUp && r.thumbUp && !(upL && upR) && palm < .30) S.dog = 1;
    } else if ((l.present || r.present) && T.straight && T.gap < .17 && t - T.lastBoth < 900) clap = 1; // 手を合わせると片方が消える
    const c0 = T.clap; T.clap = this._clap.push(clap, dt); if (T.clap && !c0) this._emit('clap', null, t); const s0 = T.summon; T.summon = this._sum.push(sum, dt); if (T.summon && !s0) this._emit('summon', null, t);
    let now = null; for (const k of ['toad', 'dog', 'bird']) if (this._sign[k].push(S[k], dt) && !now) now = k; if (now && now !== T.sign) this._emit('sign', null, t, { sign: now }); T.sign = now;
  }
  /** 遊ぶ人への助言。無ければ null */
  advice(light) {
    const l = this.left, r = this.right; if (light !== null && light < .14) return '部屋が暗く、手を見失いやすい状態です。顔の側に明かりをください。';
    if (!l.present && !r.present) return '手が映っていません。胸の高さで、カメラに手を見せてください。';
    for (const o of [l, r]) if (o.present) { if (o.depth < .24) return '手が近すぎます。もう少し離れてください。'; if (o.depth > 1.35) return '手が遠すぎます。カメラに近づいてください。'; if (o.pos.y > .93 || o.pos.x < .04 || o.pos.x > .96) return '手が画面からはみ出しています。'; } return null;
  }
}
