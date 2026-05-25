import * as THREE from 'three';

const _aim = new THREE.Vector2();
const _fwd = new THREE.Vector3();
const _tmp = new THREE.Vector3();

const MIN_INTERVAL = {
  flame_colonel: 280,
  pink_alchemist: 95,
  martial_artist: 120, // rapid Stand barrage (ORA ORA)
  sword_kirito: 480,
  shadow_user: 260     // melee punch cadence
};

const SHADOW_PUNCH_RANGE = 3.6;  // 式神使い's own fists only reach close enemies
const SHADOW_SIGN_COOLDOWN = 700; // ms between shikigami summons

export class AbilitySystem {
  constructor({ audio, effects, gunView, camera, raycaster }) {
    this.audio = audio;
    this.effects = effects;
    this.gunView = gunView;
    this.camera = camera;
    this.raycaster = raycaster;

    this.characters = { left: 'flame_colonel', right: 'flame_colonel' };
    this.lastFireMs = { left: 0, right: 0 };

    this.onFire = null;
  }

  // Back-compat — sets both slots to the same character.
  setCharacter(id) {
    this.setCharacters({ left: id, right: id });
  }

  setCharacters({ left, right }) {
    if (this.characters.left !== left) this.lastFireMs.left = 0;
    if (this.characters.right !== right) this.lastFireMs.right = 0;
    this.characters.left = left ?? this.characters.left;
    this.characters.right = right ?? this.characters.right;
  }

  reset() {
    this.lastFireMs.left = 0;
    this.lastFireMs.right = 0;
  }

  update(pose, nowMs, dt, ctx) {
    if (!pose) return;
    // 式神使い: two-hand shadow-puppet signs summon shikigami (top-level pose).
    if (this.characters.left === 'shadow_user' || this.characters.right === 'shadow_user') {
      this._handleShadowSigns(pose, nowMs, ctx);
    }
    // Run each slot independently with its own character + pose data.
    const slots = ['left', 'right'];
    for (const slot of slots) {
      const handPose = pose[slot];
      if (!handPose || !handPose.present) continue;
      const character = this.characters[slot];
      if (!character) continue;
      this._runCharacter(character, slot, handPose, nowMs, ctx);
    }
  }

  _handleShadowSigns(pose, nowMs, ctx) {
    const mgr = ctx.shikigami;
    if (!mgr) return;
    if (nowMs - (this._lastSignMs || 0) < SHADOW_SIGN_COOLDOWN) return;
    let type = null;
    if (pose.gama) type = 'gama';
    else if (pose.gyokuken) type = 'gyokuken';
    else if (pose.nue) type = 'nue';
    if (!type) return;
    if (mgr.canSummon(type) && mgr.summon(type)) {
      this._lastSignMs = nowMs;
      this.audio?.play('magicBolt');
      if (this.onFire) this.onFire('summon', 'right');
    }
  }

  _runCharacter(character, slot, handPose, nowMs, ctx) {
    const minInterval = MIN_INTERVAL[character] ?? 280;
    if (nowMs - this.lastFireMs[slot] < minInterval) return;

    if (character === 'flame_colonel') return this._fireFlame(slot, handPose, nowMs, ctx);
    if (character === 'pink_alchemist') return this._firePink(slot, handPose, nowMs, ctx);
    if (character === 'martial_artist') return this._fireFist(slot, handPose, nowMs, ctx);
    if (character === 'sword_kirito') return this._fireSlash(slot, handPose, nowMs, ctx);
    if (character === 'shadow_user') return this._fireShadowPunch(slot, handPose, nowMs, ctx);
  }

  // 式神使い's own close-range punch — only reaches nearby enemies.
  _fireShadowPunch(slot, handPose, nowMs, ctx) {
    if (!handPose.punchFired) return;
    this.lastFireMs[slot] = nowMs;
    this.audio?.play('flame');
    if (this.onFire) this.onFire('fistAir', slot, handPose);
    const origin = this.camera.position;
    let best = Infinity, target = null;
    for (const z of ctx.zombies) {
      if (!z || z.isDead?.() || z.state === 'dying' || !z.mesh) continue;
      const dx = z.mesh.position.x - origin.x;
      const dz = z.mesh.position.z - origin.z;
      const d = Math.hypot(dx, dz);
      if (d < best) { best = d; target = z; }
    }
    if (target && best < SHADOW_PUNCH_RANGE) {
      const p = target.mesh.position.clone().setY(target.mesh.position.y + 1.0);
      this._applyHit(ctx, target, 45, p, {});
    }
  }

  _firingDirAndOrigin(slot, handPose) {
    if (!handPose.aimNDC) return null;
    _aim.set(handPose.aimNDC.x, handPose.aimNDC.y);
    this.raycaster.setFromCamera(_aim, this.camera);
    _fwd.copy(this.raycaster.ray.direction);
    const origin = this.gunView.getSparkWorldPosition(slot, handPose.aimNDC);
    return { origin, dir: _fwd.clone() };
  }

  _fireFlame(slot, handPose, nowMs, ctx) {
    if (!handPose.snapFired) return;
    const fa = this._firingDirAndOrigin(slot, handPose);
    if (!fa) return;
    this.lastFireMs[slot] = nowMs;
    this.audio?.play('flame');
    if (this.onFire) this.onFire('flame', slot, handPose);
    this.effects.spawnFireball(fa.origin, fa.dir, {
      speed: 36,
      radius: 0.42,
      hitRadius: 1.0,
      damage: 50,
      lifetime: 1.8,
      onHit: (zombie, dmg, point) => {
        this._applyHit(ctx, zombie, dmg, point, { ignite: true, igniteOnKill: true });
      }
    });
  }

  _firePink(slot, handPose, nowMs, ctx) {
    if (!handPose.openPalm) return;
    const fa = this._firingDirAndOrigin(slot, handPose);
    if (!fa) return;
    this.lastFireMs[slot] = nowMs;
    this.audio?.play('magicBolt');
    if (this.onFire) this.onFire('magicBolt', slot, handPose);
    this.effects.spawnMagicBolt(fa.origin, fa.dir, {
      damage: 22,
      onHit: (zombie, dmg, point) => {
        this._applyHit(ctx, zombie, dmg, point, { ignite: false });
      }
    });
  }

  _fireFist(slot, handPose, nowMs, ctx) {
    if (!handPose.punchFired) return;
    const fa = this._firingDirAndOrigin(slot, handPose);
    if (!fa) return;
    this.lastFireMs[slot] = nowMs;
    this.audio?.play('flame');
    if (this.onFire) this.onFire('fistAir', slot, handPose);
    // 幽波紋（スタンド）: close-range, high power. Short lifetime → the punch
    // dissipates after ~4-5m so it can't reach distant enemies.
    this.effects.spawnFistAir(fa.origin, fa.dir, {
      speed: 32,
      damage: 95,
      lifetime: 0.16,
      hitRadius: 1.15,
      onHit: (zombie, dmg, point) => {
        this._applyHit(ctx, zombie, dmg, point, { ignite: false });
      }
    });
  }

  _fireSlash(slot, handPose, nowMs, ctx) {
    if (!handPose.swingDown) return;
    const fa = this._firingDirAndOrigin(slot, handPose);
    if (!fa) return;
    this.lastFireMs[slot] = nowMs;
    this.audio?.play('slash');
    if (this.onFire) this.onFire('slash', slot, handPose);
    _tmp.set(0, -0.2, -1.4).applyQuaternion(this.camera.quaternion);
    const origin = this.camera.position.clone().add(_tmp);
    this.effects.spawnSlash(origin, fa.dir, {
      speed: 30,
      damage: 60,
      lifetime: 0.85,
      width: 5.0,
      height: 1.8,
      hitWidth: 1.6,
      onHit: (zombie, dmg, point) => {
        this._applyHit(ctx, zombie, dmg, point, { ignite: false });
      }
    });
  }

  _applyHit(ctx, zombie, damage, point, opts = {}) {
    // During a time stop, hits don't kill yet — they're marked and the enemy
    // collapses when time resumes (Zombie.update handles the deferred death).
    if (ctx.gameState?.isTimeStopped?.(performance.now())) {
      zombie.markStopHit?.();
      this.effects.spawnBlood(point);
      this.effects.spawnBurst(point, {
        count: 10, radius: 0.4, speed: 5, lifetime: 0.35,
        colors: { hot: 0xffffff, cold: 0x99ffe0 }
      });
      this.audio?.play('zombieHit');
      return;
    }
    const killed = zombie.takeHit(damage, false);
    this.effects.spawnBlood(point);
    this.audio?.play('zombieHit');
    if (killed) ctx.gameState.registerKill();
    if (opts.ignite) {
      if (!killed) {
        this.effects.igniteZombie(zombie, {
          duration: 2.0,
          tickDamage: 12,
          tickInterval: 0.4,
          onKill: () => ctx.gameState.registerKill()
        });
      } else if (opts.igniteOnKill) {
        this.effects.igniteZombie(zombie, {
          duration: 1.2,
          tickDamage: 0,
          tickInterval: 1
        });
      }
    }
  }

  // Compatibility stubs (no longer used but referenced by HUD)
  getLockCount() { return 0; }
  getRepulsorCooldownPct() { return 1; }
}
