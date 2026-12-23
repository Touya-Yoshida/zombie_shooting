// 夜の筋書き。陣(ひとかたまりの敵)を倒し切ると、次の場所まで道を走る。八つ目の陣で山門の主が待つ
import { GATE, AREAS } from './Course.js';
const R = Math.random, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const START = -7;
/** s: 立つ場所  w: 出てくる幅  max: 同時に出る数  q: [秒, 種類, 数, 間隔, 足元から出るか] */
export const WAVES = [
  { s: 2, w: 4.5, max: 5, hint: '屍が起きる', q: [[0, 'walker', 4, .9], [5, 'walker', 5, .8, 1]] },
  { s: 16, w: 5, max: 9, q: [[0, 'walker', 5, .6], [3, 'runner', 3, .7], [7, 'walker', 4, .5, 1], [10, 'runner', 4, .5]] },
  { s: 46, w: 5, max: 10, hint: '足元から来る', q: [[0, 'walker', 7, .35, 1], [4, 'shroud', 3, .7], [8, 'walker', 6, .4, 1], [10, 'runner', 3, .5]] },
  { s: 62, w: 5.5, max: 10, hint: '呪いは手で払える', q: [[0, 'spitter', 2, .8], [1, 'walker', 5, .6], [6, 'shroud', 3, .7], [9, 'spitter', 3, 1], [10, 'runner', 4, .5]] },
  { s: 90, w: 1.7, max: 11, hint: '橋を渡って来る', q: [[0, 'runner', 5, .6], [4, 'armored', 2, 1], [7, 'runner', 7, .4], [10, 'walker', 5, .5], [13, 'armored', 1, 1]] },
  { s: 132.5, w: 1.5, max: 10, hint: '白い影に惑うな', q: [[0, 'shroud', 4, .7], [3, 'armored', 2, 1.2], [6, 'walker', 6, .6], [10, 'shroud', 4, .6], [12, 'runner', 4, .5]] },
  { s: 173.5, w: 2.4, max: 13, hint: '石段を駆け下りて来る', q: [[0, 'runner', 6, .5], [3, 'armored', 2, 1], [5, 'spitter', 3, .9], [7, 'walker', 7, .5], [12, 'runner', 7, .35], [14, 'shroud', 3, .5], [16, 'armored', 2, .8]] },
  { s: GATE, w: 6, max: 6, hint: '主が来る', boss: true, q: [[7, 'walker', 4, 1], [15, 'runner', 4, .6], [24, 'shroud', 3, .7]] }
];
export const KAN = ['一', '二', '三', '四', '五', '六', '七', '八'];
const area = (s) => { let a = AREAS[0]; for (const b of AREAS) if (s >= b.s) a = b; return a.name; };
export class Director {
  constructor(mode) { this.mode = mode; this.loop = 0; this.heat = .25; this.t = 0; this.i = -1; this.s = START; this.v = 0; this.st = 'rest'; this.rest = .5; this.q = []; this.tw = 0; this.next = null; this.bossT = 0; }
  /** 無傷で進むほど夜が濃くなり、傷を負うと息をつける */
  hurt(d) { this.heat = Math.max(0, this.heat - .12 - d * .018); }
  get level() { return this.loop + Math.max(0, this.i) / 8; }
  get wave() { return WAVES[this.i]; }
  get name() { return `${KAN[this.i]}の陣`; }
  get walking() { return this.st === 'walk'; }
  /** 道のりの進み 0..1 */
  get k() { return clamp(this.s / GATE, 0, 1); }
  left(G) { return this.q.length + G.enemies.filter((e) => e.alive).length; }
  _arm() { const w = this.wave, m = 1 + this.loop * .3; this.q = w.q.flatMap(([t, k, n, g, rise]) => Array.from({ length: Math.round(n * m) }, (_, j) => ({ t: t + j * g, k, rise }))).sort((a, b) => a.t - b.t); this.tw = 0; this.armed = true; this.t0 = this.t; if (w.boss) this.bossT = 34; }
  update(dt, G) {
    this.t += dt; this.heat = Math.min(1, this.heat + dt / 45);
    if (this.st === 'rest') { if ((this.rest -= dt) > 0) return; if (this.i >= WAVES.length - 1) { if (this.mode !== 'endless') return G._end('dawn'); this.loop++; this.i = -1; this.s = START; G.again(); } this.i++; this.armed = false; this.from = this.s; this.st = 'walk'; const d = this.wave.s - this.s; this.vm = clamp(d / 5.6, 3.1, 5.6); G.walk(this.s, this.wave.s); }
    if (this.st === 'walk') { // 走り出しと止まり際をなめらかに
      const w = this.wave, d = w.s - this.s; this.v += (Math.min(this.vm, .35 + d * 1.15) - this.v) * Math.min(1, dt * 3.2); this.s = Math.min(w.s, this.s + this.v * dt); if (!this.armed && d < 8) { this._arm(); G.arrive(this.name, `${area(w.s + 2)}　${w.hint || ''}`.trim(), w); } if (d < .04) { this.st = 'fight'; this.v = 0; this.s = w.s; }
    }
    if (!this.armed) return; const w = this.wave, n = G.enemies.filter((e) => e.alive && !e.K.boss).length, max = Math.min(16, Math.round(w.max * (.95 + this.heat * .55)) + this.loop * 2);
    this.tw += dt; if (!n && this.q.length && this.tw > 1 && !G.bossE) this.tw = Math.max(this.tw, this.q[0].t - .3); // 片づいたら待たせない
    if (this.q.length && this.tw >= this.q[0].t && n < max) this._spawn(this.q.shift(), w, G);
    if (w.boss && this.st === 'fight') { if (!this.boss) { this.boss = true; G.spawnBoss(this.loop); } if (G.bossE && this.tw > this.bossT) { this.bossT = this.tw + 12; ['walker', 'runner', 'walker', 'runner'].forEach((k, i) => this.q.push({ t: this.tw + i, k, rise: i === 2 })); } }
    if (this.st === 'fight' && !this.q.length && !n && !(w.boss && (G.bossE || !this.boss))) { this.boss = false; this.armed = false; this.st = 'rest'; this.rest = w.boss ? 3.2 : 1.35; G.cleared(this.name, this.t - this.t0, w); }
  }
  _spawn({ k, rise }, w, G) { const near = !!rise, z = near ? -4.8 - R() * 5 : -13 - R() * 8; G.spawn(k, { rise: near, z, x: (R() - .5) * 2 * Math.min(w.w, near ? 4.4 : 9), hp: 1 + this.loop * .35, speed: 1.08 + Math.min(.5, this.level * .34) + this.heat * .24 }); }
}
