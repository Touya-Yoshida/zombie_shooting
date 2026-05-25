import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonGradient } from './toon.js';

// Replaces the procedural background props with Quaternius "Ultimate Stylized
// Nature" models (public/models/nature/). Each prop type is drawn with ONE
// InstancedMesh per sub-mesh, so hundreds of scattered trees/bushes/grass cost
// only a handful of draw calls. Materials are re-shaded into the toon look
// (albedo kept; normal maps were stripped when the assets were trimmed).
//
// Falls back silently: if loading fails the procedural props stay.

const PROPS = [
  { file: 'DeadTree_1',  count: 7,  ring: [15, 42], targetH: 5.5, jitter: 0.5 },
  { file: 'DeadTree_3',  count: 6,  ring: [15, 44], targetH: 5.0, jitter: 0.5 },
  { file: 'DeadTree_5',  count: 5,  ring: [18, 46], targetH: 6.0, jitter: 0.5 },
  { file: 'BirchTree_1', count: 5,  ring: [20, 46], targetH: 6.5, jitter: 0.4 },
  { file: 'BirchTree_3', count: 4,  ring: [22, 46], targetH: 7.0, jitter: 0.4 },
  { file: 'Bush',        count: 10, ring: [8, 44],  targetH: 1.1, jitter: 0.5 },
  { file: 'Bush_Small',  count: 12, ring: [6, 46],  targetH: 0.7, jitter: 0.5 },
  { file: 'Grass_Large', count: 26, ring: [5, 46],  targetH: 0.6, jitter: 0.6 },
  { file: 'Grass_Small', count: 30, ring: [5, 48],  targetH: 0.4, jitter: 0.6 }
];

const _inv = new THREE.Matrix4();

// Flatten a loaded prop into baked geometries (in scene-root space) + materials.
function bakeMeshes(root) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const out = [];
  root.traverse((n) => {
    if (n.isMesh && n.geometry) {
      n.updateMatrixWorld(true);
      const g = n.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(_inv, n.matrixWorld));
      out.push({ geom: g, src: Array.isArray(n.material) ? n.material[0] : n.material });
    }
  });
  return out;
}

function toonFrom(src) {
  const m = new THREE.MeshToonMaterial({
    color: src?.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: src?.map || null,
    gradientMap: toonGradient()
  });
  // Preserve leaf/grass alpha cutout + double-siding.
  if (src?.alphaTest) m.alphaTest = src.alphaTest;
  else if (src?.map) m.alphaTest = 0.5;
  m.transparent = !!src?.transparent;
  m.side = src?.side ?? THREE.DoubleSide;
  return m;
}

export async function loadNatureMap(scene) {
  const base = import.meta.env.BASE_URL || '/';
  const loader = new GLTFLoader();
  const loadGltf = (file) => new Promise((res) => {
    loader.load(`${base}models/nature/${file}.gltf`, (g) => res(g), undefined, () => res(null));
  });

  let anyLoaded = false;
  for (const p of PROPS) {
    const gltf = await loadGltf(p.file);
    if (!gltf) continue;
    const baked = bakeMeshes(gltf.scene);
    if (!baked.length) continue;

    // Combined height to normalise scale, and base offset to plant feet at y=0.
    const box = new THREE.Box3();
    for (const b of baked) { b.geom.computeBoundingBox(); box.union(b.geom.boundingBox); }
    const H = (box.max.y - box.min.y) || 1;

    const matrices = [];
    for (let i = 0; i < p.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = p.ring[0] + Math.random() * (p.ring[1] - p.ring[0]);
      const s = (p.targetH / H) * (1 - p.jitter * 0.5 + Math.random() * p.jitter);
      matrices.push(new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(ang) * r, -box.min.y * s, Math.sin(ang) * r),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2),
        new THREE.Vector3(s, s, s)
      ));
    }

    for (const b of baked) {
      const inst = new THREE.InstancedMesh(b.geom, toonFrom(b.src), p.count);
      for (let i = 0; i < p.count; i++) inst.setMatrixAt(i, matrices[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false; // instances are spread far from the origin
      inst.castShadow = false;
      scene.add(inst);
    }
    anyLoaded = true;
  }

  // Swap out the procedural props once real nature is in.
  if (anyLoaded && scene.userData.proceduralProps) {
    const old = scene.userData.proceduralProps;
    scene.remove(old);
    old.geometry?.dispose();
    old.material?.dispose();
    scene.userData.proceduralProps = null;
  }
  return anyLoaded;
}
