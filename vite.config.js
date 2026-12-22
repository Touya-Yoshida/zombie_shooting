import { defineConfig } from 'vite';

// 同じサイト以外とは通信しない。公開版の HTML にだけ入れる(開発中は Vite の更新通知が要るため)。
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:",
  "media-src 'self' blob: mediastream:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ');
const csp = { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] };

// On GitHub Pages this app is served at /zombie_shooting/, so absolute imports
// (and runtime fetches via import.meta.env.BASE_URL) need that prefix in
// production. Locally we keep the root.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/zombie_shooting/' : '/',
  plugins: [csp],
  server: {
    host: true,
    port: 5273,
    strictPort: false
  }
}));
