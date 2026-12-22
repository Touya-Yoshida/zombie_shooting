import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), cache = new Map(), base = `${import.meta.env.BASE_URL}models/v2/`;
export function load(name) {
  if (!cache.has(name)) cache.set(name, loader.loadAsync(`${base}${name}.glb`).then((g) => {
    const root = g.scene.children[0]; const clips = {}; for (const c of g.animations) clips[c.name] = c;
    return { name, scene: g.scene, clips, info: root?.userData || {} };
  }).catch((e) => { cache.delete(name); throw e; }));
  return cache.get(name);
}
export async function loadAll(names, onStep) { let n = 0; return Object.fromEntries(await Promise.all(names.map(async (k) => { const m = await load(k); onStep?.(++n / names.length); return [k, m]; }))); }
export const cloneModel = (m) => SkeletonUtils.clone(m.scene);
export const loadTexture = (f) => new THREE.TextureLoader().loadAsync(base + f);

// 継ぎ目のない値ノイズ。石や木の細かい凹凸、煙、炎、溶ける縁に使い回す
export function noiseTexture(n = 256) {
  const r = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), out = new Float32Array(n * n), nrm = new Uint8Array(n * n * 4);
  for (let o = 0, f = 4, a = .5; o < 6; o++, f *= 2, a *= .55) {
    const g = Float32Array.from({ length: f * f }, r), s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n * f, Y = y / n * f, i = X | 0, j = Y | 0, u = s(X - i), v = s(Y - j), i1 = (i + 1) % f, j1 = (j + 1) % f; out[y * n + x] += a * ((g[j * f + i] * (1 - u) + g[j * f + i1] * u) * (1 - v) + (g[j1 * f + i] * (1 - u) + g[j1 * f + i1] * u) * v); }
  }
  let mn = 9, mx = -9; for (const v of out) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = (a, b) => (out[((b + n) % n) * n + ((a + n) % n)] - mn) / (mx - mn), k = (y * n + x) * 4; nrm[k] = 255 * h(x, y); nrm[k + 1] = 127.5 + 900 * (h(x + 1, y) - h(x - 1, y)); nrm[k + 2] = 127.5 + 900 * (h(x, y + 1) - h(x, y - 1)); nrm[k + 3] = 255; }
  const t = new THREE.DataTexture(nrm, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
let shared; export const noise = () => (shared ||= noiseTexture());
