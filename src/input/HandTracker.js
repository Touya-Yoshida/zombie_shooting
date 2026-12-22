// カメラ映像 → 手の 21 点。新しいコマが来た時だけ認識し、描画は待たせない。
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
const MODEL = { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .45, minHandPresenceConfidence: .4, minTrackingConfidence: .35 };
export class HandTracker {
  constructor() { this.onFrame = null; this.mode = 'none'; this.stats = { fps: 0, ms: 0, age: 0 }; this.light = null; this.stream = null; this.stopped = false; this._last = 0; this._t = 0; }
  async openCamera(video) {
    this.video = video;
    // 解像度より速さを優先。暗い部屋で 30fps を割りにくくなる
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 } } });
    video.srcObject = this.stream; video.muted = true; video.playsInline = true; await video.play();
    this.stream.getVideoTracks()[0]?.addEventListener('ended', () => this.onLost?.());
  }
  async init() {
    const base = new URL(import.meta.env.BASE_URL || '/', location.href).href;
    try { await this._worker(base); } catch (e) { console.warn('手の認識を同じスレッドで動かします:', e.message); await this._main(base); }
    this._loop();
  }
  _worker(base) {
    return new Promise((ok, ng) => {
      if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return ng(new Error('Worker 非対応'));
      const w = this.worker = new Worker(new URL('./trackWorker.js', import.meta.url), { type: 'module' });
      const to = setTimeout(() => { w.terminate(); this.worker = null; ng(new Error('起動待ちの時間切れ')); }, 30000);
      w.onerror = (e) => { clearTimeout(to); w.terminate(); this.worker = null; ng(new Error(e.message || 'Worker エラー')); };
      w.onmessage = ({ data }) => {
        if (data.ready) { clearTimeout(to); this.mode = `worker/${data.delegate}`; ok(); }
        else if (data.failed) { clearTimeout(to); w.terminate(); this.worker = null; ng(new Error('モデルを読めない')); }
        else if (data.warn) console.warn('[tracker]', data.warn);
        else { this.busy = false; if (data.delegate) this.mode = `worker/${data.delegate}`; this._emit(data.hands, data.t, data.ms); }
      };
      w.postMessage({ init: true, base, delegates: ['GPU', 'CPU'] });
    });
  }
  async _main(base) {
    const files = await FilesetResolver.forVisionTasks(`${base}wasm`); let err;
    for (const delegate of ['GPU', 'CPU']) {
      try { this.lmk = await HandLandmarker.createFromOptions(files, { ...MODEL, baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate } }); this.mode = `main/${delegate}`; return; } catch (e) { err = e; }
    }
    throw err;
  }
  _loop() {
    const v = this.video, rvfc = 'requestVideoFrameCallback' in v; let seen = -1, last = 0;
    const take = () => { if (this.stopped || document.hidden || v.readyState < 2) return; seen = v.currentTime; last = performance.now(); this._grab(); };
    if (rvfc) { const cb = () => { take(); if (!this.stopped) v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); }
    // 映像が画面外にあると上の通知が止まるブラウザがあるため、見張りを兼ねる
    const tick = () => { if (this.stopped) return; if (v.currentTime !== seen && (!rvfc || performance.now() - last > 250)) take(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  async _grab() {
    const now = performance.now(); if (this.busy) return;
    const t = this._t = Math.max(this._t + 1, now); // 時刻は必ず増やす
    if (now - (this._lt || 0) > 900) { this._lt = now; this._measureLight(); }
    if (this.worker) { this.busy = true; try { const frame = await createImageBitmap(this.video); this.worker.postMessage({ frame, t }, [frame]); } catch { this.busy = false; } }
    else if (this.lmk) { const s = performance.now(), r = this.lmk.detectForVideo(this.video, t); this._emit((r.landmarks || []).map((lm, i) => ({ lm, world: r.worldLandmarks[i], label: r.handedness[i]?.[0]?.categoryName, score: r.handedness[i]?.[0]?.score ?? 0 })), t, performance.now() - s); }
  }
  _emit(hands, t, ms) {
    const s = this.stats, dt = t - (this._last || t); this._last = t; if (dt > 0) s.fps += (1000 / dt - s.fps) * .08; s.ms += (ms - s.ms) * .1; s.age = performance.now() - t;
    this.onFrame?.({ hands, t, aspect: (this.video.videoWidth || 4) / (this.video.videoHeight || 3) });
  }
  _measureLight() {
    const c = this._c ||= Object.assign(document.createElement('canvas'), { width: 24, height: 18 }), g = c.getContext('2d', { willReadFrequently: true });
    try { g.drawImage(this.video, 0, 0, 24, 18); const d = g.getImageData(0, 0, 24, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; this.light = s / (d.length / 4) / 255; } catch { this.light = null; }
  }
  stop() { this.stopped = true; this.worker?.terminate(); this.lmk?.close?.(); this.stream?.getTracks().forEach((t) => t.stop()); }
}
