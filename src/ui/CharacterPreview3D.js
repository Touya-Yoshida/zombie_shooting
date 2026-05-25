import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonGradient } from '../render/toon.js';

// Rotating 3D character previews for the title-screen selection cards. One
// shared offscreen WebGL renderer draws each mapped Quaternius "Modular Women"
// model (cel-shaded, idle-animated) and blits it into each card's 2D canvas.
// Until a model is ready (or if WebGL/loading fails) the card keeps its existing
// 2D preview, so this only ever upgrades the visuals.

const CHAR_TO_MODEL = {
  flame_colonel: 'Soldier',
  pink_alchemist: 'Witch',
  martial_artist: 'Punk',
  sword_kirito: 'Medieval',
  shadow_user: 'Medieval' // placeholder (no Megumi-like model on hand)
};

const BUF_W = 250;
const BUF_H = 300;

class CharacterPreview3D {
  constructor() {
    this.ok = false;
    this.entries = [];      // { canvas, ctx, id }
    this.models = {};       // id -> { root, mixer } | 'loading' | 'failed'
    this.lastT = performance.now();
    this.yaw = 0;
  }

  _init() {
    if (this.renderer || this.ok === 'failed') return;
    try {
      this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(BUF_W, BUF_H, false);
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.0));
      const key = new THREE.DirectionalLight(0xfff0e0, 1.1);
      key.position.set(2, 4, 3);
      this.scene.add(key);
      this.camera = new THREE.PerspectiveCamera(32, BUF_W / BUF_H, 0.1, 50);
      this.camera.position.set(0, 1.0, 3.4);
      this.camera.lookAt(0, 0.95, 0);
      this.loader = new GLTFLoader();
      this.ok = true;
      requestAnimationFrame(() => this._loop());
    } catch {
      this.ok = 'failed';
    }
  }

  _applyToon(obj) {
    obj.traverse((n) => {
      if (n.isMesh && n.material) {
        const old = Array.isArray(n.material) ? n.material[0] : n.material;
        n.material = new THREE.MeshToonMaterial({
          color: old.color ? old.color.clone() : new THREE.Color(0xffffff),
          map: old.map || null,
          gradientMap: toonGradient()
        });
        n.castShadow = false;
        n.frustumCulled = false;
      }
    });
  }

  _ensure(id) {
    if (this.models[id]) return;
    const file = CHAR_TO_MODEL[id];
    if (!file) { this.models[id] = 'failed'; return; }
    this.models[id] = 'loading';
    const base = import.meta.env.BASE_URL || '/';
    this.loader.load(
      `${base}models/characters/${file}.gltf`,
      (gltf) => {
        const root = gltf.scene;
        this._applyToon(root);
        // Normalise to ~1.7m, centre on X/Z, feet at y=0.
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3(); box.getSize(size);
        const s = 1.7 / (size.y || 1);
        root.scale.setScalar(s);
        root.updateMatrixWorld(true);
        const box2 = new THREE.Box3().setFromObject(root);
        const c = new THREE.Vector3(); box2.getCenter(c);
        root.position.x -= c.x;
        root.position.z -= c.z;
        root.position.y -= box2.min.y;
        root.visible = false;
        this.scene.add(root);

        let mixer = null;
        const idle = (gltf.animations || []).find((a) => /^idle$/i.test(a.name))
          || (gltf.animations || []).find((a) => /idle/i.test(a.name))
          || (gltf.animations || [])[0];
        if (idle) {
          mixer = new THREE.AnimationMixer(root);
          mixer.clipAction(idle).play();
        }
        this.models[id] = { root, mixer };
      },
      undefined,
      () => { this.models[id] = 'failed'; }
    );
  }

  // Called from card construction: register a card canvas for a character.
  attach(canvas, id) {
    this._init();
    if (!this.ok || this.ok === 'failed') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.entries.push({ canvas, ctx, id });
    this._ensure(id);
  }

  _loop() {
    if (!this.ok || this.ok === 'failed') return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    this.yaw += dt * 0.7;

    // Advance each loaded model's idle animation once per frame.
    for (const id of Object.keys(this.models)) {
      const m = this.models[id];
      if (m && m.mixer) m.mixer.update(dt);
    }

    for (const e of this.entries) {
      // Skip cards that aren't currently visible (hidden grid / overlay closed).
      if (!e.canvas.offsetParent) continue;
      const m = this.models[e.id];
      if (!m || m === 'loading' || m === 'failed') continue;

      // Show only this model, render, blit into the card.
      m.root.visible = true;
      m.root.rotation.y = this.yaw;
      this.renderer.render(this.scene, this.camera);
      m.root.visible = false;

      e.ctx.clearRect(0, 0, e.canvas.width, e.canvas.height);
      e.ctx.drawImage(this.renderer.domElement, 0, 0, e.canvas.width, e.canvas.height);
    }

    requestAnimationFrame(() => this._loop());
  }
}

export const characterPreview = new CharacterPreview3D();
