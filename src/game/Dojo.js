// 稽古場: 選んだ技だけを、一つずつ、自分の手で覚える。見本の手が隣で動く
import * as THREE from 'three';
import { HandRig } from '../render/HandRig.js';
import { handPoints, mixPose } from '../input/handPose.js';
import { CHARS, POSE_TEXT } from '../ui/chars.js';
import { getUltimate } from './Spells.js';
const S = THREE.MathUtils.smoothstep, wv = (t, T) => (t % T) / T;
const DEMO = { // 時刻 → 手の形・傾き・ずらし
  hands: (t) => ({ p: mixPose('relaxed', 'open', .5 + .5 * Math.sin(t * 2.4)), r: [-.1, .25 * Math.sin(t * 1.2), 0] }),
  snap: (t) => { const k = wv(t, 1.7); return { p: k < .3 ? mixPose('relaxed', 'snapReady', S(k, .08, .3)) : k < .6 ? mixPose('snapReady', 'snapReady', 0) : mixPose('snapReady', 'snapDone', S(k, .6, .64)), r: [-.1, -.45, .1], g: k > .3 && k < .6 ? (k - .3) * 3 : 0 }; },
  charge: (t) => { const k = wv(t, 2.6); return { p: k < .15 ? mixPose('relaxed', 'snapReady', S(k, .02, .15)) : k < .78 ? mixPose('snapReady', 'snapReady', 0) : mixPose('snapReady', 'snapDone', S(k, .78, .81)), r: [-.1, -.45, .1], g: k > .15 && k < .78 ? (k - .15) * 1.7 : 0 }; },
  open: (t) => { const k = wv(t, 2); return { p: mixPose('fist', 'open', S(k, .3, .42) - S(k, .9, 1)), r: [-.3, 0, 0], g: k > .35 && k < .9 ? .5 : 0 }; },
  punch: (t) => { const k = wv(t, .9), u = S(k, .3, .45) - S(k, .5, .85); return { p: mixPose('fist', 'fist', 0), r: [-1.1, 0, 0], o: [0, 0, -.16 * u] }; },
  swing: (t) => { const k = wv(t, 1.3), u = S(k, .3, .5) - S(k, .72, 1); return { p: mixPose('grip', 'grip', 0), r: [-.5, 0, .5 - 1.1 * u], o: [.12 - .24 * u, .05 - .10 * u, 0] }; },
  swat: (t) => { const k = wv(t, 1), u = S(k, .3, .5) - S(k, .6, .95); return { p: mixPose('open', 'open', 0), r: [-.2, .5 - u, .3 - .8 * u], o: [.12 - .24 * u, 0, 0] }; },
  dog: () => ({ p: mixPose('thumbUp', 'thumbUp', 0), r: [0, 0, .1], two: .075 }), clap: () => ({ p: mixPose('open', 'open', 0), r: [0, 1.35, 0], two: .035 }), point: () => ({ p: mixPose('point', 'point', 0), r: [-1.35, 0, 0] }), summon: () => ({ p: mixPose('fist', 'fist', 0), r: [-.2, 0, 0], two: .07 })
};
const tap = (p) => p.replace('マウスを動かしながらクリックします', '指で素早くなぞります').replace('クリックで', '軽く触れて').replace('クリックします', '触れます').replace('長押しで連打', '触れ続けて連打').replace('長押しして、輪が閉じたら離します', '触れたまま、輪が閉じたら離します').replace('押している間', '触れている間').replace('満ちてから押して', '満ちてから触れて').replace('1 で玉犬、2 で鵺、3 で蝦蟇を呼びます', '左下の三つの印で、玉犬・鵺・蝦蟇を呼びます').replace('Space で始め、もう一度押すと次へ進みます', '右下の奥義を押して始めます。もう一度押すと次へ進みます');
export class Dojo {
  constructor(G, ui, stage, camera) { this.G = G; this.ui = ui; this.cam = stage.camera; this.useCam = camera; this.root = document.getElementById('dojo'); this.demo = { right: new HandRig('right'), left: new HandRig('left') }; for (const q in this.demo) { this.cam.add(this.demo[q].root); } this.t = 0; }
  async begin(chars, onEnd) {
    this.onEnd = onEnd; const ids = [...new Set([chars.right, chars.left])]; await Promise.all(['left', 'right'].map((q) => this.demo[q].set(chars[q]))); const L = []; if (this.useCam) L.push({ k: 'hands', h: '両手を見せる', p: '胸の高さで、手のひらをカメラへ向けてください。画面の手が同じように動きます。', n: 1, d: 'hands' });
    for (const c of ids) { const C = CHARS[c], m = !this.useCam; if (c === 'flame_colonel') L.push({ k: 'fire', c, h: '指をはじいて火を放つ', p: m ? '屍に合わせてクリックします。' : '親指と中指をつけて、パチンとはじきます。音が鳴らなくても大丈夫です。', n: 3, d: 'snap', foe: 'walker' }, { k: 'charge', c, h: '溜めてから放つ', p: m ? '長押しして、輪が閉じたら離します。' : '指をつけたまま、輪が閉じるまで待ちます。火球が大きくなり、周りも燃えます。', n: 1, d: 'charge', foe: 'walker' }); if (c === 'pink_alchemist') L.push({ k: 'bolt', c, h: '手を開いて花を放つ', p: m ? '押している間、花が飛びます。' : '手のひらを屍に向けて開きます。', n: 10, d: 'open', foe: 'walker' }, { k: 'burst', c, h: '握って溜める', p: m ? '離すと力が戻ります。満ちてから押してください。' : '拳を握ると力が戻ります。輪が満ちてから開くと、花がまとめて咲きます。', n: 2, d: 'open', foe: 'walker' }); if (c === 'martial_artist') L.push({ k: 'punch', c, h: '拳を突き出す', p: m ? 'クリックで一発、長押しで連打です。' : 'カメラに向かって拳を突き出します。続けるほど拳が増えます。', n: 5, d: 'punch', foe: 'armored' }); if (c === 'sword_kirito') L.push({ k: 'slash', c, h: '手を振り抜く', p: m ? 'マウスを動かしながらクリックします。' : '剣を振るように、手を大きく速く動かします。振った向きに斬れます。', n: 4, d: 'swing', foe: 'walker' }); if (c === 'shadow_user') L.push({ k: 'sign', c, h: '印を結んで式神を呼ぶ', p: m ? '1 で玉犬、2 で鵺、3 で蝦蟇を呼びます。' : '両手の親指を立てて近づけると玉犬。両手を広げて立てると鵺。左右の指先を合わせると蝦蟇です。', n: 1, d: 'dog', foe: 'walker' }); }
    L.push({ k: 'swat', c: ids[0], h: '飛んでくる呪いを払う', p: '緑の輪が縮んだら、手で弾くように動かします。打ち返して当てることもできます。', n: 2, d: 'swat', foe: 'spitter' }, { k: 'parry', c: ids[0], h: '振り下ろしを見切る', p: '輪が金色に変わった瞬間に、手を素早く振ります。', n: 1, d: 'swat', foe: 'near' }); const u = getUltimate(chars.right); L.push({ k: 'ult', c: chars.right, h: '奥義を唱える', p: this.useCam ? `${POSE_TEXT[u.startPose]}と始まります。声に出して読むか、その形を保つと進みます。` : 'Space で始め、もう一度押すと次へ進みます。', n: 1, d: u.startPose, foe: 'walker', ult: true });
    this.L = L; this.i = -1; this.next(); this.root.hidden = false;
  }
  get step() { return this.L?.[this.i]; } get ult() { return !!this.step?.ult; }
  next() { const G = this.G; this.i++; this.n = 0; this.cd = .5; this.hold = 0; for (const e of G.enemies) if (e.alive) { e.hp = 0; e.die({ how: 'dawn' }); } const s = this.step; if (!s) return this.finish(); const r = this.root; r.querySelector('small').textContent = `稽古 ${this.i + 1} / ${this.L.length}`; r.querySelector('h2').textContent = s.h; r.querySelector('p').textContent = this.touch && !this.useCam ? tap(s.p) : s.p; r.style.setProperty('--c', CHARS[s.c || G.chars.right].color); r.querySelector('.dots').innerHTML = '<i></i>'.repeat(Math.min(5, s.n)); if (this.i) G.audio.play('full'); }
  did(k, v) { const s = this.step; if (!s || this.wait) return; let ok = s.k === k; if (s.k === 'charge') ok = k === 'fire' && v > .75; if (s.k === 'burst') ok = false; if (!ok) return; this.n++; this._dots(); if (this.n >= s.n) this._pass(); }
  event() {} _dots() { const s = this.step, d = [...this.root.querySelectorAll('.dots i')]; d.forEach((e, i) => e.classList.toggle('on', (i + 1) / d.length <= this.n / s.n + .001)); }
  _pass() { this.wait = true; this.ui.call('よし', '', '#ffe08a'); this.G.audio.play('bloom'); this.G.after(this.step.ult ? 2.6 : .8, () => { this.wait = false; this.next(); }); }
  finish() { this.close(); this.onEnd?.(); }
  close() { this.L = null; this.root.hidden = true; for (const q in this.demo) this.demo[q].root.visible = false; }
  update(dt, inp) {
    const s = this.step; if (!s) return; this.t += dt; const G = this.G; if (s.k === 'hands' && inp.left.present && inp.right.present) { if ((this.hold += dt) > .8 && !this.wait) { this.n = 1; this._dots(); this._pass(); } } if (s.k === 'burst') { for (const q of ['left', 'right']) { const b = G.hand[q].burst; if (this._b?.[q] && !b && inp[q].open) { this.n++; this._dots(); if (this.n >= s.n && !this.wait) this._pass(); } (this._b ||= {})[q] = b; } }
    if ((this.cd -= dt) < 0 && s.foe && !this.wait) { const n = G.enemies.filter((e) => e.alive).length; if (n < (s.foe === 'spitter' || s.foe === 'near' ? 1 : s.ult ? 5 : 2)) { const e = s.foe === 'near' ? G.spawn('walker', { x: (Math.random() - .5) * 2, z: -3.4, rise: false }) : s.foe === 'spitter' ? G.spawn('spitter', { x: (Math.random() - .5) * 5, z: -9.4 }) : G.spawn(s.foe, { x: (Math.random() - .5) * 5.4, z: -5.5 - Math.random() * 2.5, rise: true, speed: .28, hp: s.foe === 'armored' ? .5 : .8 }); if (s.foe === 'spitter') e.cd = .8; this.cd = .7; } }
    // 見本の手
    const D = DEMO[s.d]; if (!D) return; const o = D(this.t), two = o.two, k = innerWidth / innerHeight, ax = k > 1.2 ? .30 : .12; for (const q of ['right', 'left']) { const r = this.demo[q], on = two || s.d === 'hands' || q === (G.chars.right === (s.c || G.chars.right) ? 'right' : 'left'); r.root.visible = !!on && !!r.model; if (!on || !r.model) continue; const sg = q === 'left' ? -1 : 1; r.pose(handPoints({ ...o.p, rot: o.r, left: q === 'left' }).map((a) => ({ x: -a[0], y: -a[1], z: a[2] })), 1, o.p.s); r.root.position.set(ax + (two ? sg * two : s.d === 'hands' ? sg * .09 : 0) + (o.o?.[0] || 0), .10 + (o.o?.[1] || 0), -.70 + (o.o?.[2] || 0)); r.model.scale.set(sg * .8, .8, .8); r.u.uK.value = .28 + (o.g || 0); }
  }
}
