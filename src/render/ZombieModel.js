import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { toonGradient } from './toon.js';
import {
  createZombieMesh,
  animateZombieWalk,
  animateZombieAttack,
  animateZombieDying
} from './ZombieMesh.js';

// Enemy model pipeline. Loads several rigged, animated monster glTFs
// (Quaternius "Ultimate Monsters", copied to public/models/monsters/) and spawns
// a RANDOM one per zombie, re-shaded into the game's anime/cel look. Falls back
// to the procedural mesh if nothing loads — so the game always runs.
//
// Monsters share a 14-clip rig: Walk / Run / Punch / Death / Idle / HitReact ...
const MONSTER_FILES = ['Demon', 'BlueDemon', 'Orc', 'Orc_Skull', 'Yeti', 'Cactoro'];
const MODEL_TARGET_HEIGHT = 1.9; // scaled so each monster is ~this tall (metres)
const MODEL_FACING_Y = 0;        // monsters face +Z (toward the player) at rot 0;
                                 // set to Math.PI if they end up facing away.

let templates = []; // [{ scene, animations, scale, yOffset }]
let loaded = false;

function _makeLoader() {
  return new GLTFLoader();
}

function _fit(scene) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = new THREE.Vector3();
  box.getSize(size);
  const h = size.y || 1;
  return { scale: MODEL_TARGET_HEIGHT / h, yOffset: -box.min.y };
}

export async function preloadZombieModel() {
  const base = import.meta.env.BASE_URL || '/';
  const loader = _makeLoader();
  const loadOne = (name) => new Promise((resolve) => {
    loader.load(
      `${base}models/monsters/${name}.gltf`,
      (gltf) => {
        const fit = _fit(gltf.scene);
        resolve({ scene: gltf.scene, animations: gltf.animations || [], ...fit });
      },
      undefined,
      () => resolve(null)
    );
  });
  const results = await Promise.all(MONSTER_FILES.map(loadOne));
  templates = results.filter(Boolean);
  loaded = templates.length > 0;
  return loaded;
}

// Replace PBR materials with cel-shaded toon materials (keeping the model's
// albedo atlas). New materials are per-instance, so the ignite tint stays
// isolated to one zombie.
function _applyToon(obj) {
  obj.traverse((n) => {
    if (n.isMesh && n.material) {
      const old = Array.isArray(n.material) ? n.material[0] : n.material;
      n.material = new THREE.MeshToonMaterial({
        color: old.color ? old.color.clone() : new THREE.Color(0xffffff),
        map: old.map || null,
        gradientMap: toonGradient()
      });
      n.castShadow = false;
    }
  });
}

function _gltfController(root, model, animations) {
  const mixer = new THREE.AnimationMixer(model);
  const find = (re) => animations.find((c) => re.test(c.name));
  // Prefer Walk over Run; avoid matching "HitReact" as an attack.
  const walkClip = find(/walk/i) || find(/run|move/i) || animations[0] || null;
  const attackClip = find(/punch|attack|bite|claw|slash|swip/i) || walkClip;
  const deathClip = find(/death|die|dead|defeat|fall/i) || null;

  const actions = {};
  if (walkClip) actions.walk = mixer.clipAction(walkClip);
  if (attackClip) actions.attack = mixer.clipAction(attackClip);
  if (deathClip) actions.death = mixer.clipAction(deathClip);

  let current = null;
  let curAction = null;
  const play = (name, loop, fade) => {
    const next = actions[name];
    if (!next || current === name) return;
    if (curAction) curAction.fadeOut(fade);
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    next.fadeIn(fade).play();
    curAction = next;
    current = name;
  };

  return {
    dyingDuration: deathClip ? deathClip.duration : 0.7,
    walk(nowMs, speed) {
      play('walk', true, 0.2);
      if (actions.walk) actions.walk.timeScale = Math.max(0.6, speed || 1);
    },
    attack() { play('attack', true, 0.15); },
    dying(t) {
      if (actions.death) play('death', false, 0.1);
      else root.rotation.x = Math.min(Math.PI / 2, t * 4);
    },
    update(dt) { mixer.update(dt); },
    dispose() {
      mixer.stopAllAction();
      model.traverse((n) => {
        if (n.isMesh && n.material) {
          if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
          else n.material.dispose();
        }
      });
    }
  };
}

function _proceduralController(mesh) {
  return {
    dyingDuration: 0.7,
    walk(nowMs, speed) { animateZombieWalk(mesh, nowMs * 0.001, speed); },
    attack(nowMs) { animateZombieAttack(mesh, nowMs * 0.001); },
    dying(t) { animateZombieDying(mesh, t); },
    update() {},
    dispose() {
      mesh.traverse((n) => {
        if (n.userData?.isOutline) return; // shared geometry/material
        if (n.geometry) n.geometry.dispose?.();
        if (n.material) {
          if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
          else n.material.dispose?.();
        }
      });
    }
  };
}

// Returns { mesh, controller }. Picks a random monster when models are loaded.
export function makeZombie() {
  if (loaded && templates.length) {
    const tpl = templates[Math.floor(Math.random() * templates.length)];
    const root = new THREE.Group();
    const model = cloneSkeleton(tpl.scene);
    model.position.y = tpl.yOffset;
    model.rotation.y = MODEL_FACING_Y;
    root.add(model);
    root.scale.setScalar(tpl.scale);
    root.userData.bodyPart = 'body';
    _applyToon(model);
    return { mesh: root, controller: _gltfController(root, model, tpl.animations) };
  }
  const mesh = createZombieMesh();
  return { mesh, controller: _proceduralController(mesh) };
}

export function isZombieModelLoaded() {
  return loaded;
}
