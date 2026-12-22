// 夜の筋書き。三分間を三つの刻に分け、山と谷を作る
const R = Math.random, pick = (o) => { let s = 0, r; for (const k in o) s += o[k]; r = R() * s; for (const k in o) if ((r -= o[k]) < 0) return k; return 'walker'; };
export const PHASES = [
  { t: 0, name: '丑の刻', sub: '屍が起きる', mix: { walker: 1 }, gap: 2.3, max: 4 },
  { t: 16, mix: { walker: 5, runner: 1.6 }, gap: 1.7, max: 6 },
  { t: 34, mix: { walker: 4, runner: 3 }, gap: 1.15, max: 9 },
  { t: 48, rest: true, name: '寅の刻', sub: '呪いは手で払える', mix: { spitter: 1 }, gap: 1.6, max: 2 },
  { t: 56, mix: { walker: 4, spitter: 1.5, shroud: 2 }, gap: 1.5, max: 8 },
  { t: 76, mix: { armored: 2, walker: 3, runner: 2, spitter: 1 }, gap: 1.35, max: 9 },
  { t: 94, mix: { runner: 5, shroud: 2, walker: 2 }, gap: .85, max: 12 },
  { t: 108, rest: true, name: '暁', sub: '山門の主が来る', boss: true, mix: { walker: 1 }, gap: 4.5, max: 3 },
  { t: 140, mix: { walker: 3, runner: 2, spitter: 1 }, gap: 2.4, max: 6 },
  { t: 162, mix: { walker: 4, runner: 4, armored: 1.4, shroud: 2 }, gap: .9, max: 12, name: '夜明け前', sub: 'あと少し' }
];
export class Director {
  constructor(mode) { this.mode = mode; this.t = 0; this.i = -1; this.cd = 1.2; this.loop = 0; this.calm = 0; this.heat = .25; }
  /** 無傷で進むほど夜が濃くなり、傷を負うと息をつける */
  hurt(d) { this.heat = Math.max(0, this.heat - .12 - d * .018); }
  get level() { return this.loop + this.t / 180; }
  update(dt, G) {
    this.t += dt; this.heat = Math.min(1, this.heat + dt / 38); const L = this.mode === 'endless' ? 170 : 1e9; if (this.t > L) { this.t = 34; this.i = 1; this.loop++; }
    while (this.i < PHASES.length - 1 && this.t >= PHASES[this.i + 1].t) { const p = PHASES[++this.i]; if (p.rest) this.calm = 2.6; if (p.name) G.phase(p); if (p.boss) G.spawnBoss(this.loop); }
    if ((this.calm -= dt) > 0) return; const p = PHASES[this.i]; this.cd -= dt; if (this.cd > 0) return;
    const n = G.enemies.filter((e) => e.alive && !e.K.boss).length, max = Math.min(16, Math.round(p.max * (.9 + this.heat * .9)) + this.loop * 2), ease = (G.hp < 30 ? 1.5 : 1) * (.98 - .58 * this.heat); if (n >= max) { this.cd = .25; return; }
    this.cd = p.gap * ease / (1 + this.loop * .22) * (.7 + R() * .6); let k = pick(p.mix); if (k === 'spitter' && G.enemies.filter((e) => e.alive && e.kind === 'spitter').length > 2) k = 'walker';
    const near = R() < .30 + this.heat * .18 && k !== 'spitter'; G.spawn(k, { rise: near, hp: 1 + this.loop * .35, speed: 1 + Math.min(.45, this.level * .16) + this.heat * .14 }); if (k === 'runner' && R() < .4) G.spawn('runner', { speed: 1.05 });
  }
}
