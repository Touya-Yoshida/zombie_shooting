import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { toonGradient } from './toon.js';

// Loads the three shikigami models (Quaternius monsters, copied to
// public/models/shikigami/), re-shaded into the toon look, and hands out
// per-instance clones with an AnimationMixer + named action set.
//   gyokuken (玉犬)  → Dog   (ground melee bite)
//   nue      (鵺)    → Dragon (flying, attacks from above)
//   gama     (蝦蟇)  → Frog  (tongue attack)
const FILES = { gyokuken: 'Dog', nue: 'Dragon', gama: 'Frog', mahoraga: 'Mahoraga' };
const TARGET_H = { gyokuken: 1.1, nue: 1.5, gama: 1.0, mahoraga: 2.6 };

const templates = {}; // type -> { scene, animations, scale, yOffset }
let loaded = false;

function fit(scene, targetH) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  return { scale: targetH / (size.y || 1), yOffset: -box.min.y };
}

export async function preloadShikigami() {
  const base = import.meta.env.BASE_URL || '/';
  const loader = new GLTFLoader();
  const loadOne = (type) => new Promise((resolve) => {
    loader.load(
      `${base}models/shikigami/${FILES[type]}.gltf`,
      (gltf) => {
        templates[type] = {
          scene: gltf.scene,
          animations: gltf.animations || [],
          ...fit(gltf.scene, TARGET_H[type])
        };
        resolve(true);
      },
      undefined,
      () => resolve(false)
    );
  });
  const ok = await Promise.all(Object.keys(FILES).map(loadOne));
  loaded = ok.some(Boolean);
  return loaded;
}

export function isShikigamiLoaded() {
  return loaded;
}

function applyToon(obj, tint) {
  obj.traverse((n) => {
    if (n.isMesh && n.material) {
      const old = Array.isArray(n.material) ? n.material[0] : n.material;
      const color = old.color ? old.color.clone() : new THREE.Color(0xffffff);
      if (tint) color.lerp(new THREE.Color(tint), 0.35);
      n.material = new THREE.MeshToonMaterial({
        color,
        map: old.map || null,
        gradientMap: toonGradient()
      });
      n.castShadow = false;
    }
  });
}

// Build a shikigami instance. Returns { root, mixer, actions, deathDur } or null.
export function makeShikigami(type, tint) {
  const tpl = templates[type];
  if (!tpl) return null;
  const root = new THREE.Group();
  const model = cloneSkeleton(tpl.scene);
  model.position.y = tpl.yOffset;
  root.add(model);
  root.scale.setScalar(tpl.scale);
  applyToon(model, tint);

  const mixer = new THREE.AnimationMixer(model);
  const find = (re) => tpl.animations.find((c) => re.test(c.name));
  const clips = {
    idle: find(/idle|flying_idle/i) || tpl.animations[0],
    move: find(/walk|run|fast_flying|flying/i) || find(/idle/i),
    attack: find(/bite|punch|headbutt|attack/i) || find(/walk/i),
    death: find(/death|die/i) || null
  };
  const actions = {};
  for (const k of Object.keys(clips)) {
    if (clips[k]) actions[k] = mixer.clipAction(clips[k]);
  }
  return {
    root,
    mixer,
    actions,
    deathDur: clips.death ? clips.death.duration : 0.8
  };
}
