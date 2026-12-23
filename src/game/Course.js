// 道筋。夜の参道を、戦う場所と走る区間に分けて一本につなぐ。
// s = 歩いた距離(m)。世界は s=GATE(山門の前)を原点とし、-Z へ進む。
// 遊び手は常に原点に立ち、世界のほうを動かす。敵・狙い・当たりの計算は「目の前」の座標のままで済む
const D = Math.PI / 180;
/** [長さ, 曲がる角度(左が正)] */
const LEGS = [[30, 0], [13, 52], [30, 0], [15, -68], [38, 0], [10, 34], [32, 0], [9, -18], [34, 0], [70, 0]];
export const BRIDGE = [100, 114], STAIR = [181, 193], RISE = 5.32, TUNNEL = [142, 168], GRAVE = [40, 78], GATE = 202, END = 262, STEP = .5;
export const AREAS = [{ s: 0, name: '参道' }, { s: 38, name: '墓地' }, { s: 84, name: '朱の橋' }, { s: 133, name: '千本鳥居' }, { s: 172, name: '石段' }, { s: 194, name: '山門' }];
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 道の高さ。太鼓橋で上がって下り、石段で登る */
export function level(s) { const m = (BRIDGE[0] + BRIDGE[1]) / 2, h = (BRIDGE[1] - BRIDGE[0]) / 2, q = (s - m) / h; return (Math.abs(q) < 1 ? 1.10 * (1 - q * q) : 0) + RISE * Math.min(1, Math.max(0, (s - STAIR[0]) / (STAIR[1] - STAIR[0]))) - RISE; }
const PTS = (() => { // 中心線を細かく並べる
  const o = []; let x = 0, z = 0, a = 0, s = -30; const put = () => o.push({ s, x, z, a }), go = (n, k) => { for (let i = 0; i < n; i++) { put(); a += k / 2; x -= Math.sin(a) * STEP; z -= Math.cos(a) * STEP; a += k / 2; s += STEP; } };
  go(60, 0); for (const [l, t] of LEGS) { const n = Math.round(l / STEP); go(n, t * D / n); } put(); const g = o.find((p) => p.s >= GATE), c = Math.cos(-g.a), q = Math.sin(-g.a);
  return o.map((p) => { const dx = p.x - g.x, dz = p.z - g.z; return { s: p.s, x: dx * c + dz * q, z: -dx * q + dz * c, a: p.a - g.a }; });
})();
/** 道の上の点 {x,y,z,a}。a は向き(Y 軸まわり) */
export function at(s, lat = 0) { const f = Math.min(PTS.length - 1.001, Math.max(0, (s - PTS[0].s) / STEP)), i = f | 0, k = f - i, p = PTS[i], q = PTS[i + 1], a = p.a + (q.a - p.a) * k; return { x: p.x + (q.x - p.x) * k + Math.cos(a) * lat, y: level(s), z: p.z + (q.z - p.z) * k - Math.sin(a) * lat, a }; }
/** 世界の点に一番近い道 {s, lat}。hint があれば、その前後だけを見る */
export function near(x, z, hint) { let b = 1e9, j = 0; const i0 = hint === undefined ? 0 : Math.max(0, ((hint - 25 - PTS[0].s) / STEP) | 0), i1 = hint === undefined ? PTS.length : Math.min(PTS.length, ((hint + 50 - PTS[0].s) / STEP) | 0); for (let i = i0; i < i1; i++) { const p = PTS[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < b) { b = d; j = i; } } const p = PTS[j], dx = x - p.x, dz = z - p.z; return { s: p.s - dx * Math.sin(p.a) - dz * Math.cos(p.a), lat: dx * Math.cos(p.a) - dz * Math.sin(p.a), d: Math.sqrt(b) }; }
/** 地面の高さ(世界)。橋の下は池、道から離れるほど盛り上がる */
export function ground(s, lat, walk = false) {
  const m = (BRIDGE[0] + BRIDGE[1]) / 2, on = Math.abs(lat), k = Math.max(0, on - 3.6), pond = walk && on < 2.9 ? 0 : 1 - sm(3.4, 7.4, Math.hypot(s - m, lat * .42)), arch = Math.abs(s - m) < (BRIDGE[1] - BRIDGE[0]) / 2 && !(walk && on < 2.9) ? level(s) + RISE : 0;
  return level(s) - arch + (k > .2 || !walk ? -.06 + Math.min(1.7, k * k * .012) : 0) - pond * 2.3 - (!walk && on < 4 && s > STAIR[0] - 1 && s < STAIR[1] + 1 ? .35 : 0);
}
