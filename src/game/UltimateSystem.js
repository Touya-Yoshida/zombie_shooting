import * as THREE from 'three';
import { SpeechChant } from '../input/SpeechChant.js';
import { ChantOverlay } from '../ui/ChantOverlay.js';
import { getUltimate, chantMatch } from './Spells.js';

const CHARGE_KILLS = 3;     // kills needed to charge the ultimate
const MIN_VERSE_MS = 700;   // min dwell per verse before voice auto-advance
const _fwd = new THREE.Vector3();

// Orchestrates per-character ultimates. The focus character's `kind` decides the
// flow:
//   'chant'    → charge → 合掌 → voice verses → forward-cone AoE (mage, 黒棺)
//   'timestop' → charge → point index finger → freeze enemies + invuln (幽波紋使い)
//   'none'     → no ultimate (charge UI hidden)
export class UltimateSystem {
  constructor({ effects, camera, audio }) {
    this.effects = effects;
    this.camera = camera;
    this.audio = audio;

    this.overlay = new ChantOverlay();
    this.chant = new SpeechChant();
    this.chant.onTranscript = (t) => this._onTranscript(t);
    this.chant.onError = () => {};

    this.state = 'idle'; // idle | ready | chanting | casting
    this.baselineKills = 0;
    this.activeUlt = null;
    this.verseIndex = 0;
    this.verseStartMs = 0;
    this._ctx = null;
    this._pointFrames = 0;
  }

  reset() {
    this.chant.stop();
    this.state = 'idle';
    this.baselineKills = 0;
    this.activeUlt = null;
    this.verseIndex = 0;
    this._ctx = null;
    this._pointFrames = 0;
    this.overlay.hidePanel();
    this.overlay.hideTimeStop();
    this.overlay.setCharge(0, CHARGE_KILLS);
  }

  abort() {
    this.chant.stop();
    this.state = 'idle';
    this.overlay.hideAll();
  }

  _focusCharacter(ctx) {
    const chars = ctx?.characters;
    return chars?.right || chars?.left || 'flame_colonel';
  }

  update(pose, nowMs, ctx) {
    this._ctx = ctx;
    const focus = this._focusCharacter(ctx);
    const ult = getUltimate(focus);

    if (ult.kind === 'none') {
      this.overlay.setChargeHidden(true);
      this.overlay.hidePanel();
      this.state = 'idle';
      this._pointFrames = 0;
      return;
    }
    this.overlay.setChargeHidden(false);

    const kills = ctx?.gameState?.kills ?? 0;
    const charge = this.debugAlwaysReady
      ? CHARGE_KILLS
      : Math.max(0, Math.min(CHARGE_KILLS, kills - this.baselineKills));

    if (this.state === 'idle') {
      this.overlay.setCharge(charge, CHARGE_KILLS);
      this._pointFrames = 0;
      if (charge >= CHARGE_KILLS) this._enterReady(ult);
    } else if (this.state === 'ready') {
      this.overlay.setCharge(CHARGE_KILLS, CHARGE_KILLS);
      // Every ultimate now chants to activate; only the START GESTURE differs:
      //   'point'  → 人差し指をカメラに向ける（幽波紋使い）
      //   'summon' → 両手グー（式神使い・魔虚羅）
      //   default  → 合掌 / twoHandPush（魔法使い）
      let start = false;
      if (ult.startPose === 'point') {
        // Hold a few frames so a noisy frame / a punch can't trigger it.
        if (pose?.pointAtCamera) {
          this._pointFrames = (this._pointFrames || 0) + 1;
          if (this._pointFrames >= 3) start = true;
        } else {
          this._pointFrames = 0;
        }
      } else if (ult.startPose === 'summon') {
        start = !!pose?.summonPose;
      } else {
        start = !!pose?.twoHandPushFired;
      }
      if (start) this._startChant(nowMs, ult);
    }
  }

  _enterReady(ult) {
    this.state = 'ready';
    this.activeUlt = ult;
    this.overlay.showReady(ult, this.chant.supported);
    this.audio?.play('lockOn');
  }

  // ----- Chant kind (mage) -----
  _startChant(nowMs, ult) {
    this.activeUlt = ult;
    this.verseIndex = 0;
    this.verseStartMs = nowMs;
    this._pointFrames = 0;
    this.state = 'chanting';
    if (this.chant.supported) this.chant.start('ja-JP');
    this.overlay.showVerse(ult, 0, ult.verses.length, ult.verses[0], this.chant.supported);
    this.audio?.play('snapPrime');
  }

  _onTranscript(text) {
    if (this.state !== 'chanting' || !this.activeUlt) return;
    this.overlay.setTranscript(text);
    const now = performance.now();
    if (now - this.verseStartMs < MIN_VERSE_MS) return;
    if (chantMatch(text, this.activeUlt.verses[this.verseIndex]).ok) this._advanceVerse(now);
  }

  fallbackAdvance() {
    if (this.state !== 'chanting') return;
    this._advanceVerse(performance.now());
  }

  _advanceVerse(now) {
    this.audio?.play('chantBeat');
    this.overlay.pulseVerse();
    this.verseIndex++;
    if (this.verseIndex >= this.activeUlt.verses.length) {
      this._fireChantUltimate();
      return;
    }
    this.overlay.showVerse(
      this.activeUlt, this.verseIndex, this.activeUlt.verses.length,
      this.activeUlt.verses[this.verseIndex], this.chant.supported
    );
    this.overlay.setTranscript('');
    this.chant.resetSegment();
    this.verseStartMs = now;
  }

  _fireChantUltimate() {
    this.state = 'casting';
    this.chant.stop();
    const ult = this.activeUlt;
    this.overlay.flashCast(ult);
    this.audio?.play('ultimate');
    if (ult.effect === 'mahoraga') {
      this._ctx?.shikigami?.summonMahoraga?.(ult.durationMs ?? 20000);
    } else if (ult.effect === 'timestop') {
      this._ctx?.gameState?.startTimeStop?.(performance.now(), ult.durationMs ?? 9000);
    } else {
      this._applyAoE(ult);
    }
    this.baselineKills = this._ctx?.gameState?.kills ?? this.baselineKills;
    this.state = 'idle';
    this.activeUlt = null;
    this.overlay.setCharge(0, CHARGE_KILLS);
  }

  // Drive the time-stop banner/countdown + screen filter from the game loop.
  updateTimeStopUI(nowMs, gameState) {
    const remain = gameState?.timeStopRemainingMs?.(nowMs) ?? 0;
    this.overlay.setTimeStop(remain > 0, Math.ceil(remain / 1000));
  }

  _applyAoE(ult) {
    const ctx = this._ctx;
    if (!ctx) return;
    const { zombies = [], gameState } = ctx;
    const origin = this.camera.position.clone();
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _fwd.y = 0;
    if (_fwd.lengthSq() < 1e-8) _fwd.set(0, 0, -1);
    _fwd.normalize();

    this.effects.spawnUltimate(ult.effect, origin, _fwd, {
      color: ult.color,
      range: ult.range,
      halfAngle: ult.halfAngle
    });

    const cosThresh = Math.cos(ult.halfAngle);
    const targets = [];
    for (const z of zombies) {
      if (!z || z.isDead?.() || z.state === 'dying' || !z.mesh) continue;
      const dx = z.mesh.position.x - origin.x;
      const dz = z.mesh.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > ult.range) continue;
      const dot = dist > 1e-3 ? (dx * _fwd.x + dz * _fwd.z) / dist : 1;
      if (dot < cosThresh) continue;
      targets.push({ z, dist, dx, dz });
    }
    targets.sort((a, b) => a.dist - b.dist);

    targets.forEach((t, i) => {
      const { z, dist } = t;
      if (!z || z.isDead?.() || !z.mesh) return;
      const point = z.mesh.position.clone().setY(z.mesh.position.y + 1.0);
      const killed = z.takeHit(ult.damage, false);
      if (killed) gameState?.registerKill();
      const delay = Math.min(450, (dist / ult.range) * 350) + i * 12;
      setTimeout(() => {
        this.effects.spawnBlood(point);
        this.effects.spawnBurst(point, {
          count: 20, radius: 0.55, speed: 6, lifetime: 0.5,
          colors: { hot: 0xffffff, cold: 0x99ddff }
        });
      }, delay);
    });
  }
}
