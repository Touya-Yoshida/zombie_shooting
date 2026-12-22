// 認識の定量比較。合成した手の動きに実際のカメラに近い劣化(ぶれ・欠落・左右の取り違え)を加え、
// 正解と突き合わせる。 node tools/tracking-test.mjs [旧 PoseClassifier.js のパス]
import { GestureEngine } from '../src/input/GestureEngine.js';
import { handPoints, toMediaPipe, mixPose } from '../src/input/handPose.js';
const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const oldPath = process.argv[2]; const Old = oldPath ? (await import(new URL(oldPath, `file://${process.cwd()}/`))).PoseClassifier : null;
const sm = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
// 1つの場面 = 時刻 → 左右の手。truth = [{type,t,slot}]
function scene(kind, r) {
  const H = [], truth = [], T = 12000, z = .42 + r() * .5, jx = r() * .1, ry = (r() - .5) * .9, rx = (r() - .5) * .5, ev = [];
  for (let t = 700; t < T - 700; t += 750 + r() * 500) ev.push(t);
  const base = (t, s) => ({ x: (s === 'right' ? .30 : .70) + Math.sin(t / 1700 + jx * 9) * .06, y: .55 + Math.sin(t / 1300) * .05, z });
  const at = (t) => {
    const hands = [];
    for (const s of kind.slots) {
      const b = base(t, s); let pose = { curl: [.25, .2, .25, .3, .3] }, rot = [rx, ry, 0], motion = 0; const e = ev.find((q) => t > q - 420 && t < q + 330), k = e === undefined ? null : t - e;
      if (kind.name === 'snap') { if (k === null) pose = mixPose('relaxed', 'relaxed', 0); else if (k < 0) pose = mixPose('relaxed', 'snapReady', sm(-420, -230, k)); else pose = mixPose('snapReady', 'snapDone', sm(0, 45, k)); if (k > 150) pose = mixPose('snapDone', 'relaxed', sm(150, 320, k)); motion = k !== null && k > 0 && k < 60 ? .9 : 0; }
      if (kind.name === 'swing') { pose = mixPose('grip', 'grip', 0); if (k !== null) { const u = sm(-60, 100, k), a = e % 7, back = sm(160, 330, k), g = u - back; b.x -= Math.cos(a) * .34 * g / z * .5; b.y += Math.sin(a) * .34 * g / z * .5; motion = k > -40 && k < 90 ? .75 : 0; } }
      if (kind.name === 'punch') { pose = mixPose('fist', 'fist', 0); if (k !== null) { const u = sm(-60, 90, k) - sm(120, 320, k); b.z -= .15 * u; motion = k > -40 && k < 80 ? .25 : 0; } }
      if (kind.name === 'idle') { pose = mixPose('relaxed', r.sel || (r.sel = ['open', 'fist', 'point', 'relaxed'][Math.floor(r() * 4)]), sm(0, 1, Math.sin(t / 900))); b.x += Math.sin(t / 400) * .03; }
      if (kind.name === 'cross') { const u = Math.sin(t / 1400); b.x = .5 + (s === 'right' ? -1 : 1) * .22 * u; b.y = .55 + (s === 'right' ? .06 : -.06); pose = mixPose('open', 'open', 0); }
      hands.push({ slot: s, pose, rot, motion, ...b });
    } return hands;
  };
  if (!['idle', 'cross'].includes(kind.name)) for (const e of ev) truth.push({ t: e, slot: kind.slots[0], a: e % 7 }); return { at, truth, T };
}
function degrade(hs, r, asp) {
  const g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()), out = [];
  for (const h of hs) {
    if (r() < .012 + h.motion * .75) continue; // 速い動きで見失う
    const left = h.slot === 'left', m = toMediaPipe(handPoints({ ...h.pose, rot: h.rot, left }), { x: h.x, y: h.y, z: h.z, left, aspect: asp }), n = .0026 + h.motion * .012, wn = .0034 + h.motion * .006;
    for (const p of m.lm) { p.x += g() * n; p.y += g() * n * asp; } for (const p of m.world) { p.x += g() * wn; p.y += g() * wn; p.z += g() * wn * 1.9; } if (r() < .04) { m.label = left ? 'Right' : 'Left'; m.score = .5 + r() * .3; } else m.score = .9; m.id = h.slot; out.push(m);
  } if (r() < .5) out.reverse(); return out;
}
const asp = 4 / 3, SEEDS = 40, res = {};
const KINDS = [{ name: 'snap', slots: ['right'] }, { name: 'swing', slots: ['right'] }, { name: 'punch', slots: ['right'] }, { name: 'idle', slots: ['right'] }, { name: 'cross', slots: ['left', 'right'] }];
for (const kind of KINDS) for (const sys of Old ? ['旧', '新'] : ['新']) {
  const R = { 正解: 0, 検出: 0, 誤発火: 0, 戻り: 0, 遅れ: [], 照準: [], 角度: [], 取違: 0, 枚数: 0, 秒: 0, 揺れ: [] };
  for (let s = 0; s < SEEDS; s++) {
    const r = rng(s * 97 + 13), sc = scene(kind, r), fps = 22 + r() * 9, en = sys === '新' ? new GestureEngine() : new Old(), got = [], aims = []; let pid = null;
    for (let t = 0; t < sc.T; t += 1000 / fps * (.85 + r() * .3)) {
      const truth = sc.at(t), H = degrade(truth, r, asp); R.枚数++;
      if (sys === '新') {
        en.push({ hands: H, t, aspect: asp }); for (const e of en.drain()) if (e.type === kind.name || (kind.name === 'idle' && ['snap', 'swing', 'punch'].includes(e.type))) got.push(e);
        aims.push({ t, ...en.right.aim, p: en.right.present }); if (kind.name === 'cross') for (const q of ['left', 'right']) { const o = en[q], h = H.find((m) => m.lm === o.image); if (h && h.id !== q) R.取違++; }
      } else {
        const p = en.classify({ landmarks: H.map((h) => h.lm), worldLandmarks: H.map((h) => h.world), handedness: H.map((h) => [{ categoryName: h.label, score: h.score }]) }, t);
        for (const q of ['left', 'right']) { const o = p[q]; if (!o.present) continue; const f = { snap: o.snapFired, swing: o.swingDown, punch: o.punchFired }; if (kind.name === 'idle' ? f.snap || f.swing || f.punch : f[kind.name]) got.push({ t, slot: q, aim: o.aimNDC }); }
        const o = p.right.present ? p.right : p.left; aims.push({ t, ...(o.aimNDC || { x: 0, y: 0 }), p: o.present }); if (kind.name === 'cross' && H.length === 2) { const o2 = [...H].sort((a, b) => (1 - a.lm[9].x) - (1 - b.lm[9].x)); if (o2[0].id !== 'left') R.取違 += 2; }
      }
    }
    R.秒 += sc.T / 1000; R.正解 += sc.truth.length; const used = new Set();
    for (const g of sc.truth) {
      const i = got.findIndex((e, j) => !used.has(j) && e.t > g.t - 90 && e.t < g.t + 420); if (i < 0) continue; used.add(i); R.検出++; R.遅れ.push(got[i].t - g.t);
      if (got[i].aim) { const before = aims.filter((a) => a.t > g.t - 420 && a.t < g.t - 200 && a.p); if (before.length) { const mx = before.reduce((q, a) => q + a.x, 0) / before.length, my = before.reduce((q, a) => q + a.y, 0) / before.length; R.照準.push(Math.hypot(got[i].aim.x - mx, got[i].aim.y - my)); } }
      if (got[i].dir) { const ex = Math.cos(g.a), ey = -Math.sin(g.a); R.角度.push(Math.acos(Math.max(-1, Math.min(1, got[i].dir.x * ex + got[i].dir.y * ey))) * 57.3); }
    } for (const [j, e] of got.entries()) { if (used.has(j)) continue; if (kind.name === 'swing' && sc.truth.some((g) => e.t > g.t + 150 && e.t < g.t + 480)) R.戻り++; else R.誤発火++; }
  }
  const med = (a) => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null, f = (v, n = 1) => v === null ? '-' : +v.toFixed(n);
  res[`${kind.name} ${sys}`] = { 検出率: R.正解 ? f(R.検出 / R.正解 * 100) + '%' : '-', '誤発火/分': f(R.誤発火 / R.秒 * 60, 2), 戻り斬り: R.戻り || '-', '遅れms': f(med(R.遅れ), 0), 発射時の照準ずれ: f(med(R.照準), 3), 角度誤差: f(med(R.角度)), 左右取違: kind.name === 'cross' ? f(R.取違 / R.枚数 / 2 * 100, 2) + '%' : '-' };
}
console.table(res);
