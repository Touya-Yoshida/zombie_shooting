// 手の認識に使う MediaPipe は、利用統計を開発元へ送る仕組みを持つ(映像そのものは送らない)。
// このゲームは同じサイト以外と通信しない約束なので、外への送信をここで止める。
// ページ側は CSP(vite.config.js)でも塞ぐ。Worker にはページの CSP が効かないため、この蓋が要る。
const own = (u) => { try { const x = new URL(typeof u === 'string' || u instanceof URL ? u : u.url, self.location.href); return x.origin === self.location.origin || x.protocol === 'blob:' || x.protocol === 'data:'; } catch { return false; } };
const real = self.fetch.bind(self);
self.fetch = (u, o) => own(u) ? real(u, o) : Promise.resolve(new Response('', { status: 200 }));
if (self.XMLHttpRequest) { const open = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...r) { if (!own(u)) throw new Error('外部との通信は止めています'); return open.call(this, m, u, ...r); }; }
if (self.navigator?.sendBeacon) { const b = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, d) => own(u) ? b(u, d) : true; }
