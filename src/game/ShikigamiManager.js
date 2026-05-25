import * as THREE from 'three';
import { makeShikigami, isShikigamiLoaded } from '../render/ShikigamiModel.js';

// Per-type combat parameters and summon caps.
const PARAMS = {
  gyokuken: { hp: 5, speed: 6.0, range: 2.4, dmg: 50, cd: 0.55, flying: false, y: 0,   tint: 0x2a2a3a, fx: 'bite' },
  nue:      { hp: 5, speed: 7.5, range: 20,  dmg: 45, cd: 1.0,  flying: true,  y: 4.5, tint: 0x4a3a66, fx: 'lightning' },
  gama:     { hp: 2, speed: 5.0, range: 5.0, dmg: 40, cd: 0.8,  flying: false, y: 0,   tint: 0x3e6b34, fx: 'tongue' },
  // 魔虚羅 (ultimate): time-limited, invulnerable, hits hard and fast.
  mahoraga: { hp: 999, speed: 9.0, range: 4.0, dmg: 999, cd: 0.35, flying: false, y: 0, tint: 0x2a2236, fx: 'lightning', invuln: true }
};
const MAX = { gyokuken: 1, nue: 1, gama: 3, mahoraga: 1 };

const _tmp = new THREE.Vector3();

class Shikigami {
  constructor(type, inst) {
    this.type = type;
    this.p = PARAMS[type];
    this.root = inst.root;
    this.mixer = inst.mixer;
    this.actions = inst.actions;
    this.deathDur = inst.deathDur;
    this.hp = this.p.hp;
    this.maxHp = this.p.hp;
    this.state = 'active'; // active | dying | dead
    this.dyingTime = 0;
    this.lastAttackMs = 0;
    this.lastHitMs = 0;
    this._curAction = null;
    this.root.position.y = this.p.y;
    this.invuln = !!this.p.invuln;
    this.lifeMs = inst.lifeMs || 0; // >0 = time-limited (魔虚羅)
  }

  _play(name, loop = true, fade = 0.2) {
    const next = this.actions[name];
    if (!next || this._curAction === next) return;
    if (this._curAction) this._curAction.fadeOut(fade);
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    next.fadeIn(fade).play();
    this._curAction = next;
  }

  // Hit by a zombie (discrete). Returns true if this killed the shikigami.
  takeHit() {
    if (this.state !== 'active' || this.invuln) return false;
    this.hp -= 1;
    if (this.hp <= 0) {
      this.state = 'dying';
      this.dyingTime = 0;
      this._play('death', false, 0.1);
      return true;
    }
    return false;
  }

  isDead() { return this.state === 'dead'; }
  isActive() { return this.state === 'active'; }

  update(dt, now, zombies, playerPos, gameState, effects) {
    this.mixer.update(dt);
    // Time-limited summons (魔虚羅) expire on their own timer.
    if (this.lifeMs > 0 && this.state === 'active') {
      this.lifeMs -= dt * 1000;
      if (this.lifeMs <= 0) { this.state = 'dying'; this.dyingTime = 0; this._play('death', false, 0.1); }
    }
    if (this.state === 'dying') {
      this.dyingTime += dt;
      if (this.dyingTime > this.deathDur) this.state = 'dead';
      return;
    }

    // Nearest living zombie (horizontal distance).
    let target = null;
    let best = Infinity;
    for (const z of zombies) {
      if (!z || z.isDead?.() || z.state === 'dying' || !z.mesh) continue;
      const dx = z.mesh.position.x - this.root.position.x;
      const dz = z.mesh.position.z - this.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < best) { best = d; target = z; }
    }

    const targetY = this.p.y;
    this.root.position.y += (targetY - this.root.position.y) * Math.min(1, dt * 4);

    if (!target) {
      // Idle: drift to the player's side / above them.
      _tmp.set(playerPos.x + 2.5, this.p.y, playerPos.z - 1.5);
      this._stepToward(_tmp, dt, this.p.speed * 0.6);
      this._play('idle');
      return;
    }

    const tx = target.mesh.position.x;
    const tz = target.mesh.position.z;
    const dx = tx - this.root.position.x;
    const dz = tz - this.root.position.z;
    const dist = Math.hypot(dx, dz);
    this.root.rotation.y = Math.atan2(dx, dz);

    if (dist > this.p.range) {
      this._tmpStep(tx, tz, dt, this.p.speed);
      this._play('move');
    } else {
      this._play('attack');
      if (now - this.lastAttackMs > this.p.cd * 1000) {
        this.lastAttackMs = now;
        this._attack(target, effects, gameState);
      }
    }
  }

  _stepToward(vec, dt, speed) {
    this._tmpStep(vec.x, vec.z, dt, speed);
  }

  _tmpStep(tx, tz, dt, speed) {
    const dx = tx - this.root.position.x;
    const dz = tz - this.root.position.z;
    const d = Math.hypot(dx, dz) || 1;
    this.root.position.x += (dx / d) * speed * dt;
    this.root.position.z += (dz / d) * speed * dt;
    this.root.rotation.y = Math.atan2(dx, dz);
  }

  _attack(zombie, effects, gameState) {
    const hitPoint = zombie.mesh.position.clone().setY(zombie.mesh.position.y + 1.0);
    if (this.p.fx === 'lightning') {
      effects.spawnLightningStrike(hitPoint, 0x9fd8ff);
    } else if (this.p.fx === 'tongue') {
      const from = this.root.position.clone().setY(0.6);
      effects.spawnTongue(from, hitPoint, 0x8fd86a);
    } else {
      effects.spawnBurst(hitPoint, { count: 14, radius: 0.45, speed: 6, lifetime: 0.4,
        colors: { hot: 0xffffff, cold: 0xaabbff } });
    }
    effects.spawnBlood(hitPoint);
    const killed = zombie.takeHit(this.p.dmg, false);
    if (killed) gameState?.registerKill();
  }
}

export class ShikigamiManager {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.list = [];
    this.counts = { gyokuken: 0, nue: 0, gama: 0 };
  }

  canSummon(type) {
    if (!isShikigamiLoaded() || !PARAMS[type]) return false;
    return (this.counts[type] || 0) < MAX[type];
  }

  summon(type) {
    if (!this.canSummon(type)) return false;
    const inst = makeShikigami(type, PARAMS[type].tint);
    if (!inst) return false;
    const s = new Shikigami(type, inst);
    this.scene.add(s.root);
    this.list.push(s);
    this.counts[type] = (this.counts[type] || 0) + 1;
    return true;
  }

  // 魔虚羅 (ultimate): a time-limited, invulnerable shikigami that auto-clears
  // enemies for `durationMs`. Returns true if summoned.
  summonMahoraga(durationMs = 20000) {
    if (!isShikigamiLoaded() || (this.counts.mahoraga || 0) >= MAX.mahoraga) return false;
    const inst = makeShikigami('mahoraga', PARAMS.mahoraga.tint);
    if (!inst) return false;
    inst.lifeMs = durationMs;
    const s = new Shikigami('mahoraga', inst);
    this.scene.add(s.root);
    this.list.push(s);
    this.counts.mahoraga = (this.counts.mahoraga || 0) + 1;
    return true;
  }

  // Active shikigami that zombies can target/attack.
  targets() {
    return this.list.filter((s) => s.isActive());
  }

  update(dt, now, zombies, playerPos, gameState) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      // Freeze during a time stop (mahoraga / za warudo).
      if (gameState.isTimeStopped?.(now)) { s.mixer.update(0); continue; }
      s.update(dt, now, zombies, playerPos, gameState, this.effects);
      if (s.isDead()) {
        this.scene.remove(s.root);
        s.root.traverse((n) => {
          if (n.isMesh && n.material) {
            if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
            else n.material.dispose?.();
          }
        });
        this.counts[s.type] = Math.max(0, (this.counts[s.type] || 0) - 1);
        this.list.splice(i, 1);
      }
    }
  }

  reset() {
    for (const s of this.list) this.scene.remove(s.root);
    this.list = [];
    this.counts = { gyokuken: 0, nue: 0, gama: 0 };
  }
}
