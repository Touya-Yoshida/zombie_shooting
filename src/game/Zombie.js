import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { makeZombie } from '../render/ZombieModel.js';

const STATE = {
  WALKING: 'walking',
  ATTACKING: 'attacking',
  DYING: 'dying',
  DEAD: 'dead'
};

let zombieIdCounter = 0;

export class Zombie {
  constructor(scene, position) {
    this.id = zombieIdCounter++;
    this.scene = scene;
    const { mesh, controller } = makeZombie();
    this.mesh = mesh;
    this.anim = controller;
    this.mesh.position.copy(position);
    this.mesh.userData.zombieRef = this;
    this.mesh.traverse((node) => {
      node.userData.zombieRef = this;
    });
    scene.add(this.mesh);
    this.hp = CONFIG.ZOMBIES.BODY_HP;
    this.state = STATE.WALKING;
    this.dyingTime = 0;
    this.lastAttackMs = 0;
    this.tmp = new THREE.Vector3();
    // 「ザ・ワールド」: struck while time was stopped → dies when time resumes.
    this.hitWhileStopped = false;
    this._wasStopped = false;
  }

  // Record a hit landed during a time stop (the kill is deferred to resume).
  markStopHit() {
    if (this.state === STATE.DYING || this.state === STATE.DEAD) return;
    this.hitWhileStopped = true;
  }

  takeHit(damage, isHeadshot) {
    if (this.state === STATE.DYING || this.state === STATE.DEAD) return false;
    this.hp -= damage;
    if (this.hp <= 0) {
      this.state = STATE.DYING;
      this.dyingTime = 0;
      return true;
    }
    return false;
  }

  isDead() {
    return this.state === STATE.DEAD;
  }

  // `targetPos` is the point to walk toward (player or a shikigami). `onMelee`
  // is invoked while in melee range and allowed to attack, applying the damage
  // appropriate to whatever is being attacked.
  update(dt, nowMs, targetPos, gameState, audio, canAttack = true, onMelee = null) {
    if (this.state === STATE.DEAD) return;

    // 「ザ・ワールド」: time is stopped — hold pose, don't move/attack/deal damage.
    if (gameState.isTimeStopped?.(nowMs)) {
      this._wasStopped = true;
      this.anim.update(0);
      return;
    }

    // Time just resumed: anything the player struck during the stop collapses.
    if (this._wasStopped) {
      this._wasStopped = false;
      if (this.hitWhileStopped && this.state !== STATE.DYING && this.state !== STATE.DEAD) {
        this.hitWhileStopped = false;
        this.state = STATE.DYING;
        this.dyingTime = 0;
        gameState.registerKill();
      }
    }

    // Advances the animation mixer (glTF) or is a no-op (procedural).
    this.anim.update(dt);

    if (this.state === STATE.DYING) {
      this.dyingTime += dt;
      this.anim.dying(this.dyingTime);
      if (this.dyingTime > (this.anim.dyingDuration ?? 0.7)) {
        this.state = STATE.DEAD;
        this.scene.remove(this.mesh);
        this.anim.dispose();
      }
      return;
    }

    this.tmp.copy(targetPos).sub(this.mesh.position);
    this.tmp.y = 0;
    const distance = this.tmp.length();

    if (distance < CONFIG.ZOMBIES.MELEE_RANGE) {
      this.state = STATE.ATTACKING;
      this.anim.attack(nowMs);
      if (canAttack && onMelee) {
        onMelee(dt, nowMs);
        if (nowMs - this.lastAttackMs > 600 && audio) {
          audio.play('zombieGrowl');
          this.lastAttackMs = nowMs;
        }
      }
    } else {
      this.state = STATE.WALKING;
      this.tmp.normalize();
      const speed = CONFIG.ZOMBIES.WALK_SPEED;
      this.mesh.position.x += this.tmp.x * speed * dt;
      this.mesh.position.z += this.tmp.z * speed * dt;
      const angle = Math.atan2(this.tmp.x, this.tmp.z);
      this.mesh.rotation.y = angle;
      this.anim.walk(nowMs, 1);
    }
  }
}
