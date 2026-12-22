// 手の認識を描画と別のスレッドで動かす。1枚処理し終えるまで次は受け取らない。
import './offline.js';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
let lmk = null, base = '', now = '', cost = 0, n = 0, tried = false;
self.onmessage = async ({ data }) => {
  if (data.init) {
    base = data.base; const order = softwareGpu() ? [...data.delegates].reverse() : data.delegates; tried = order[0] === 'CPU';
    for (const delegate of order) {
      try {
        lmk = await create(base, delegate); now = delegate; self.postMessage({ ready: true, delegate }); return;
      } catch (e) { self.postMessage({ warn: `${delegate}: ${e?.message || e}` }); }
    }
    self.postMessage({ failed: true }); return;
  }
  const { frame, t } = data; const s = performance.now(); let hands = [];
  try { hands = pack(lmk.detectForVideo(frame, t)); } catch (e) { self.postMessage({ warn: String(e?.message || e) }); }
  const ms = performance.now() - s; frame.close();
  // GPU が遅い機械では CPU を試し、速い方を残す。最初の数枚は準備の時間なので数えない
  if (!tried && ++n > 4) { cost += ms; if (n >= 12) { tried = true; if (cost / (n - 4) > 40) await compare(cost / (n - 4)); } }
  self.postMessage({ hands, t, ms, delegate: now });
};
async function compare(gpu) {
  try {
    const c = await create(base, 'CPU'), blank = new OffscreenCanvas(320, 240); blank.getContext('2d').fillRect(0, 0, 320, 240); let sum = 0;
    for (let i = 0; i < 5; i++) { const s = performance.now(); c.detectForVideo(blank, i + 1); if (i > 1) sum += performance.now() - s; }
    if (sum / 3 < gpu * .8) { lmk.close(); lmk = c; now = 'CPU'; } else c.close();
  } catch (e) { self.postMessage({ warn: `CPU: ${e?.message || e}` }); }
}
function softwareGpu() {
  try { const g = new OffscreenCanvas(1, 1).getContext('webgl2'); if (!g) return true; const x = g.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software|basic render/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); } catch { return false; }
}
async function create(base, delegate) {
  const files = await FilesetResolver.forVisionTasks(`${base}wasm`, true);
  return HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .45, minHandPresenceConfidence: .4, minTrackingConfidence: .35 });
}
function pack(r) {
  return (r?.landmarks || []).map((lm, i) => ({ lm, world: r.worldLandmarks[i], label: r.handedness[i]?.[0]?.categoryName, score: r.handedness[i]?.[0]?.score ?? 0 }));
}
