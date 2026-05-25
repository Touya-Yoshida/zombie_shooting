import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Zombie } from './Zombie.js';

export class ZombieSpawner {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;
    this.zombies = [];
    this.lastSpawnMs = 0;
    this.startTimeMs = 0;
    this._tmpPos = new THREE.Vector3();
    this.spawnIntervalMul = 1.0;
    this.maxConcurrentMul = 1.0;
  }

  // Clamp configured arc to the camera's actual horizontal FOV so zombies
  // never spawn outside the visible frustum (with a small inset so a zombie's
  // body sits comfortably inside the screen edge instead of half-clipped).
  _visibleArc() {
    const configured = CONFIG.ZOMBIES.SPAWN_FRONT_ARC_RAD ?? Math.PI;
    if (!this.camera) return configured;
    const vFov = (this.camera.fov ?? 70) * Math.PI / 180;
    const aspect = this.camera.aspect ?? (window.innerWidth / window.innerHeight);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const edgeMargin = 0.18; // ~10° inset on each side
    const visible = Math.max(0.4, hFov - edgeMargin * 2);
    return Math.min(configured, visible);
  }

  start(nowMs) {
    this.startTimeMs = nowMs;
    this.lastSpawnMs = nowMs - CONFIG.ZOMBIES.SPAWN_BASE_INTERVAL_MS * this.spawnIntervalMul;
  }

  setDifficultyMultipliers({ spawnInterval = 1.0, maxConcurrent = 1.0 } = {}) {
    this.spawnIntervalMul = spawnInterval;
    this.maxConcurrentMul = maxConcurrent;
  }

  reset() {
    for (const z of this.zombies) {
      this.scene.remove(z.mesh);
    }
    this.zombies = [];
  }

  computeInterval(nowMs) {
    const elapsedSec = (nowMs - this.startTimeMs) / 1000;
    const base = CONFIG.ZOMBIES.SPAWN_BASE_INTERVAL_MS - elapsedSec * CONFIG.ZOMBIES.SPAWN_INTERVAL_DECAY_PER_SEC;
    return Math.max(
      CONFIG.ZOMBIES.SPAWN_MIN_INTERVAL_MS * this.spawnIntervalMul,
      base * this.spawnIntervalMul
    );
  }

  _maxConcurrent() {
    return Math.max(4, Math.round(CONFIG.ZOMBIES.MAX_CONCURRENT * this.maxConcurrentMul));
  }

  update(dt, nowMs, playerPos, gameState, audio, shikigami = null) {
    // During a time stop, freeze spawning (existing zombies self-freeze in
    // Zombie.update) and keep the spawn clock from accumulating a burst.
    const frozen = gameState.isTimeStopped?.(nowMs);
    if (frozen) this.lastSpawnMs = nowMs;
    const interval = this.computeInterval(nowMs);
    const maxConc = this._maxConcurrent();
    const aliveCount = this.zombies.filter((z) => !z.isDead()).length;
    if (
      !frozen &&
      nowMs - this.lastSpawnMs > interval &&
      aliveCount < maxConc
    ) {
      const elapsedSec = (nowMs - this.startTimeMs) / 1000;
      let spawnCount = 1;
      if (elapsedSec > (CONFIG.ZOMBIES.BURST_AT_SEC_2 ?? Infinity)) {
        spawnCount += CONFIG.ZOMBIES.BURST_EXTRA_2 ?? 0;
      } else if (elapsedSec > (CONFIG.ZOMBIES.BURST_AT_SEC ?? Infinity)) {
        spawnCount += CONFIG.ZOMBIES.BURST_EXTRA ?? 0;
      }
      const room = maxConc - aliveCount;
      spawnCount = Math.min(spawnCount, room);
      for (let i = 0; i < spawnCount; i++) this.spawn(playerPos);
      this.lastSpawnMs = nowMs;
    }

    // Each zombie targets the NEAREST of the player or any active shikigami.
    // Player attacks deal continuous DPS (capped to N simultaneous attackers);
    // shikigami take discrete hits on an interval until their HP runs out.
    const maxAttackers = CONFIG.ZOMBIES.MAX_SIMULTANEOUS_ATTACKERS ?? 4;
    const meleeRange = CONFIG.ZOMBIES.MELEE_RANGE;
    const dps = CONFIG.ZOMBIES.MELEE_DPS;
    const shList = shikigami ? shikigami.targets() : [];

    const xz = (pos, z) => Math.hypot(pos.x - z.mesh.position.x, pos.z - z.mesh.position.z);
    const alive = this.zombies.filter((z) => !z.isDead());
    const assign = alive.map((z) => {
      let tgtPos = playerPos, type = 'player', ref = null, best = xz(playerPos, z);
      for (const s of shList) {
        const d = xz(s.root.position, z);
        if (d < best) { best = d; tgtPos = s.root.position; type = 'shikigami'; ref = s; }
      }
      return { z, tgtPos, type, ref, d: best };
    });

    // Cap how many player-targeting zombies can land hits (nearest first).
    const playerMelee = assign
      .filter((a) => a.type === 'player' && a.d < meleeRange)
      .sort((a, b) => a.d - b.d);

    for (const a of assign) {
      let canAttack = false;
      let onMelee = null;
      if (a.type === 'player') {
        canAttack = a.d < meleeRange && playerMelee.indexOf(a) < maxAttackers;
        onMelee = (dt2, now2) => gameState.takeDamage(dps * dt2, now2);
      } else {
        const s = a.ref;
        canAttack = true;
        onMelee = (dt2, now2) => {
          if (now2 - (s.lastHitMs || 0) > 700) { s.lastHitMs = now2; s.takeHit(); }
        };
      }
      a.z.update(dt, nowMs, a.tgtPos, gameState, audio, canAttack, onMelee);
    }
    this.zombies = this.zombies.filter((z) => !z.isDead());
  }

  spawn(playerPos) {
    // Spawn within a forward arc only (camera is fixed looking down -Z).
    // Arc is clamped to camera's actual horizontal FOV so spawns stay on-screen.
    const arc = this._visibleArc();
    const a = (Math.random() - 0.5) * arc;
    const radius =
      CONFIG.ZOMBIES.SPAWN_RADIUS_MIN +
      Math.random() * (CONFIG.ZOMBIES.SPAWN_RADIUS_MAX - CONFIG.ZOMBIES.SPAWN_RADIUS_MIN);
    this._tmpPos.set(
      playerPos.x + Math.sin(a) * radius,
      0,
      playerPos.z - Math.cos(a) * radius
    );
    const zombie = new Zombie(this.scene, this._tmpPos);
    this.zombies.push(zombie);
  }

  getMeshes() {
    return this.zombies
      .filter((z) => !z.isDead() && z.mesh)
      .map((z) => z.mesh);
  }
}
