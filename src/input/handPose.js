// 手の骨組み。3Dモデル(tools/models/hand.py)と同じ寸法で 21 点を合成する。
// 稽古場の見本、マウス操作の手、認識の検証データに使う。
// 座標: ゲーム側は 指先 +Y / 手の甲 +Z / 右手の親指 -X (m)。MediaPipe 側は x,y を反転したもの。
export const LM = { WRIST: 0, THUMB: [1, 2, 3, 4], INDEX: [5, 6, 7, 8], MIDDLE: [9, 10, 11, 12], RING: [13, 14, 15, 16], PINKY: [17, 18, 19, 20] };
export const FINGERS = [LM.THUMB, LM.INDEX, LM.MIDDLE, LM.RING, LM.PINKY];
const BASE = [
  { o: [-.021, .022, -.009], d: [-.56, .80, -.16], l: [.044, .032, .027] },
  { o: [-.028, .090, 0], d: [-.07, 1, 0], l: [.044, .026, .023] },
  { o: [-.005, .094, .002], d: [-.005, 1, 0], l: [.049, .030, .024] },
  { o: [.017, .089, 0], d: [.06, 1, 0], l: [.045, .028, .023] },
  { o: [.036, .079, -.004], d: [.15, 1, 0], l: [.034, .020, .021] }
];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function turn(v, k, a) { // ロドリゲスの回転
  const c = Math.cos(a), s = Math.sin(a), x = cross(k, v), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}
function reach(p, l, t) { // FABRIK: 根元を動かさずに先端を t へ
  const o = p[0].slice();
  for (let n = 0; n < 8; n++) {
    p[3] = t.slice();
    for (let i = 2; i >= 0; i--) { const d = norm([0, 1, 2].map((k) => p[i][k] - p[i + 1][k])); p[i] = p[i + 1].map((v, k) => v + d[k] * l[i]); }
    p[0] = o.slice();
    for (let i = 1; i < 4; i++) { const d = norm([0, 1, 2].map((k) => p[i][k] - p[i - 1][k])); p[i] = p[i - 1].map((v, k) => v + d[k] * l[i - 1]); }
  }
  return p;
}
export const euler = (x, y, z) => (v) => turn(turn(turn(v, [0, 0, 1], z), [1, 0, 0], x), [0, 1, 0], y);

/** curl: [親指,人差し指,中指,薬指,小指] 0=伸ばす 1=曲げる。pinch: 親指と中指を合わせる 0..1 */
export function handPoints({ curl = [0, 0, 0, 0, 0], pinch = 0, spread = 1, rot = [0, 0, 0], left = false } = {}) {
  const pts = [[0, 0, 0]];
  BASE.forEach((b, f) => {
    const d0 = norm([b.d[0] * (f ? spread : 1), b.d[1], b.d[2]]), c = Math.min(1, Math.max(0, curl[f])); let p = [b.o];
    if (f === 0) { const ax = norm([.35, .25, .9]); let d = turn(d0, [0, 1, 0], c * 1.0); for (let i = 0; i < 3; i++) { d = turn(d, ax, -c * [.35, .75, .85][i]); p.push(p[i].map((v, k) => v + d[k] * b.l[i])); } }
    else { let d = d0; for (let i = 0; i < 3; i++) { d = turn(d, [1, 0, 0], -(c * [1.35, 1.75, 1.05][i] + [.08, .10, .06][i])); p.push(p[i].map((v, k) => v + d[k] * b.l[i])); } }
    if (pinch > 0 && (f === 0 || f === 2)) { const m = [-.020, .092, -.062], t = p[3].map((v, k) => v + (m[k] + (f ? [.004, .003, 0][k] : [-.004, -.003, 0][k]) - v) * pinch); p = reach(p, b.l, t); }
    pts.push(...p);
  });
  const R = euler(...rot); return pts.map((p) => { const q = R(p); return left ? [-q[0], q[1], q[2]] : q; });
}

/** MediaPipe の結果と同じ形にする。x,y: 画像上の手首(0..1, 反転前) z: カメラからの距離(m) */
export function toMediaPipe(pts, { x = .5, y = .6, z = .55, aspect = 4 / 3, left = false, f = 1.2 } = {}) {
  const c = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / 21), X = (x - .5) * aspect * z / f, Y = (y - .5) * z / f;
  const world = pts.map((p) => ({ x: -(p[0] - c[0]), y: -(p[1] - c[1]), z: p[2] - c[2] }));
  const lm = pts.map((p) => { const Z = z + p[2]; return { x: .5 + (X - p[0]) * f / Z / aspect, y: .5 + (Y - p[1]) * f / Z, z: p[2] * f / z / aspect }; });
  return { lm, world, label: left ? 'Left' : 'Right', score: 1 };
}
export const POSES = {
  open: { curl: [0, 0, 0, 0, 0] }, relaxed: { curl: [.25, .22, .28, .32, .36] }, fist: { curl: [.85, 1, 1, 1, 1] }, point: { curl: [.7, 0, .95, 1, 1] }, pistol: { curl: [0, 0, .95, 1, 1] },
  snapReady: { curl: [.2, .25, .3, .85, .9], pinch: 1 }, snapDone: { curl: [.55, .25, .95, .9, .92] }, grip: { curl: [.8, .8, .86, .9, .92] }, thumbUp: { curl: [0, .95, 1, 1, 1] }
};
export function mixPose(a, b, t) {
  const A = POSES[a] || a, B = POSES[b] || b, m = (x, y) => x + (y - x) * t;
  return { s: [a, b, t], curl: A.curl.map((v, i) => m(v, B.curl[i])), pinch: m(A.pinch || 0, B.pinch || 0), spread: m(A.spread ?? 1, B.spread ?? 1), rot: [0, 1, 2].map((i) => m(A.rot?.[i] || 0, B.rot?.[i] || 0)) };
}
