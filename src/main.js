import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createScene } from './render/Scene.js';
import { createCamera, handleResize } from './render/Camera.js';
import { GunViewModel } from './render/GunViewModel.js';
import { CharacterViewModel } from './render/CharacterViewModel.js';
import { Effects } from './render/Effects.js';
import { HandTracker } from './input/HandTracker.js';
import { PoseClassifier } from './input/PoseClassifier.js';
import { Calibration } from './input/Calibration.js';
import { GameState, STATE } from './game/GameState.js';
import { WeaponSystem } from './game/WeaponSystem.js';
import { AbilitySystem } from './game/AbilitySystem.js';
import { UltimateSystem } from './game/UltimateSystem.js';
import { ZombieSpawner } from './game/ZombieSpawner.js';
import { preloadZombieModel } from './render/ZombieModel.js';
import { loadNatureMap } from './render/NatureMap.js';
import { preloadShikigami } from './render/ShikigamiModel.js';
import { ShikigamiManager } from './game/ShikigamiManager.js';
import { AudioBus } from './audio/AudioBus.js';
import { HUD } from './ui/HUD.js';
import { Reticle } from './ui/Reticle.js';
import { HandStatusOverlay } from './ui/HandStatusOverlay.js';
import { VtuberAvatar, CHARACTERS, drawCharacterPreview } from './ui/VtuberAvatar.js';
import { HandDemo } from './ui/HandDemo.js';
import { characterPreview } from './ui/CharacterPreview3D.js';
import { performHitscan } from './util/raycast.js';
import { submitScore, getScores, computeScore, formatSurvivedMs, clearScores } from './game/HighScores.js';

const video = document.getElementById('video');
const canvas = document.getElementById('three');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');
const recalibrateBtn = document.getElementById('recalibrate-btn');
const calibOverlay = document.getElementById('calibration-overlay');
const calibTitle = document.getElementById('calib-title');
const calibInstruction = document.getElementById('calib-instruction');
const calibStep = document.getElementById('calib-step');
const calibProgressBar = document.getElementById('calib-progress-bar');
const calibStatus = document.getElementById('calib-status');
const calibSkipBtn = document.getElementById('calib-skip-btn');
const gameoverOverlay = document.getElementById('gameover-overlay');
const gameoverTitle = document.getElementById('gameover-title');
const finalTime = document.getElementById('final-time');
const finalKills = document.getElementById('final-kills');
const restartBtn = document.getElementById('restart-btn');
const characterSelect = document.getElementById('character-select');
const dualCharacterSelect = document.getElementById('dual-character-select');
const characterSelectLeft = document.getElementById('character-select-left');
const characterSelectRight = document.getElementById('character-select-right');
const charSelectLabel = document.getElementById('char-select-label');
const handModeSelect = document.getElementById('hand-mode-select');
const modeSelect = document.getElementById('mode-select');
const scoreboardList = document.getElementById('scoreboard-list');
const scoreboardTabs = document.querySelectorAll('.scoreboard-tab');
const scoresClearBtn = document.getElementById('scores-clear-btn');
const gameoverCause = document.getElementById('gameover-cause');
const gameoverRank = document.getElementById('gameover-rank');
const gameoverScoreList = document.getElementById('gameover-scoreboard-list');
const finalScore = document.getElementById('final-score');
const backToTitleBtn = document.getElementById('back-to-title-btn');
const modeBadge = document.getElementById('mode-badge');
const handDemoCanvas = document.getElementById('hand-demo');
const handDemo = handDemoCanvas ? new HandDemo(handDemoCanvas) : null;
const damageVignette = document.getElementById('damage-vignette');
const gestureDebugBtn = document.getElementById('gesture-debug-btn');
const gestureDebugOverlay = document.getElementById('gesture-debug');
const gestureDebugReadout = document.getElementById('gesture-debug-readout');
const gestureDebugExit = document.getElementById('gesture-debug-exit');
let gestureDebug = false;

const SELECT_KEY = 'flame_alchemist_select_v1';
const stored = (() => {
  try { return JSON.parse(localStorage.getItem(SELECT_KEY) || '{}'); } catch { return {}; }
})();
const isValidChar = (id) => CHARACTERS[id] && id !== 'robo_pilot' && id !== 'special_forces';
let selectedCharacter = isValidChar(stored.character) ? stored.character : 'flame_colonel';
let handMode = stored.handMode === 'dual' ? 'dual' : 'same';
let selectedRight = isValidChar(stored.rightCharacter) ? stored.rightCharacter : selectedCharacter;
let selectedLeft = isValidChar(stored.leftCharacter) ? stored.leftCharacter : selectedCharacter;
let selectedMode = stored.mode === 'endless' ? 'endless' : 'timed';

function persistSelection() {
  try {
    localStorage.setItem(SELECT_KEY, JSON.stringify({
      character: selectedCharacter,
      handMode,
      leftCharacter: selectedLeft,
      rightCharacter: selectedRight,
      mode: selectedMode
    }));
  } catch {}
}

function effectiveCharacters() {
  if (handMode === 'same') return { left: selectedCharacter, right: selectedCharacter };
  return { left: selectedLeft, right: selectedRight };
}

function _makeCard(id, { compact = false, selectedId, onPick }) {
  const c = CHARACTERS[id];
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'char-card' + (compact ? ' compact' : '') + (id === selectedId ? ' selected' : '');
  card.dataset.char = id;
  const cv = document.createElement('canvas');
  cv.width = compact ? 80 : 120;
  cv.height = compact ? 96 : 144;
  card.appendChild(cv);
  const name = document.createElement('div');
  name.className = 'char-name';
  name.textContent = c.name;
  card.appendChild(name);
  const sub = document.createElement('div');
  sub.className = 'char-sub';
  sub.textContent = c.subtitle;
  card.appendChild(sub);
  card.addEventListener('click', () => onPick(id));
  drawCharacterPreview(cv, id);
  // Upgrade the 2D preview to a rotating 3D character model if available.
  characterPreview.attach(cv, id);
  return card;
}

function _refreshCardSelection(container, selectedId) {
  for (const el of container.querySelectorAll('.char-card')) {
    el.classList.toggle('selected', el.dataset.char === selectedId);
  }
}

function applyCharacterSelection() {
  const eff = effectiveCharacters();
  abilitySystem.setCharacters?.(eff);
  gunView.setCharacters?.(eff);
  // Avatar / demo follow whichever character was last interacted with.
  // For 'same' mode that's selectedCharacter; for 'dual' mode we show the right hand.
  const focus = handMode === 'same' ? selectedCharacter : selectedRight;
  handOverlay.setCharacter(focus);
  handDemo?.setCharacter(focus);
  updateAbilityHint();
}

function buildCharacterCards() {
  // Single-grid (same mode)
  characterSelect.innerHTML = '';
  for (const id of Object.keys(CHARACTERS)) {
    const card = _makeCard(id, {
      selectedId: selectedCharacter,
      onPick: (picked) => {
        selectedCharacter = picked;
        // Keep dual selections in sync until the user enters dual mode.
        if (handMode === 'same') { selectedRight = picked; selectedLeft = picked; }
        persistSelection();
        _refreshCardSelection(characterSelect, selectedCharacter);
        applyCharacterSelection();
      }
    });
    characterSelect.appendChild(card);
  }

  // Dual-grid (dual mode) — left and right rows
  characterSelectLeft.innerHTML = '';
  characterSelectRight.innerHTML = '';
  for (const id of Object.keys(CHARACTERS)) {
    characterSelectLeft.appendChild(_makeCard(id, {
      compact: true,
      selectedId: selectedLeft,
      onPick: (picked) => {
        selectedLeft = picked;
        persistSelection();
        _refreshCardSelection(characterSelectLeft, selectedLeft);
        applyCharacterSelection();
      }
    }));
    characterSelectRight.appendChild(_makeCard(id, {
      compact: true,
      selectedId: selectedRight,
      onPick: (picked) => {
        selectedRight = picked;
        persistSelection();
        _refreshCardSelection(characterSelectRight, selectedRight);
        applyCharacterSelection();
      }
    }));
  }

  applyHandModeUI();
}

function applyHandModeUI() {
  if (handMode === 'same') {
    characterSelect.style.display = '';
    dualCharacterSelect.style.display = 'none';
    if (charSelectLabel) charSelectLabel.textContent = 'キャラクターを選択';
  } else {
    characterSelect.style.display = 'none';
    dualCharacterSelect.style.display = '';
    if (charSelectLabel) charSelectLabel.textContent = '左右それぞれ選択';
  }
  if (handModeSelect) {
    for (const el of handModeSelect.querySelectorAll('.hand-mode-card')) {
      el.classList.toggle('selected', el.dataset.handmode === handMode);
    }
  }
}

function bindHandModeCards() {
  if (!handModeSelect) return;
  for (const card of handModeSelect.querySelectorAll('.hand-mode-card')) {
    card.addEventListener('click', () => {
      handMode = card.dataset.handmode;
      persistSelection();
      applyHandModeUI();
      applyCharacterSelection();
    });
  }
}

function bindModeCards() {
  for (const card of modeSelect.querySelectorAll('.mode-card')) {
    card.classList.toggle('selected', card.dataset.mode === selectedMode);
    card.addEventListener('click', () => {
      selectedMode = card.dataset.mode;
      persistSelection();
      for (const el of modeSelect.querySelectorAll('.mode-card')) {
        el.classList.toggle('selected', el.dataset.mode === selectedMode);
      }
      renderScoreboard();
    });
  }
}

let scoreboardTab = 'timed';
function renderScoreboard(highlightRecord = null) {
  scoreboardTab = selectedMode;
  for (const t of scoreboardTabs) {
    t.classList.toggle('selected', t.dataset.tab === scoreboardTab);
  }
  scoreboardList.innerHTML = '';
  const list = getScores(scoreboardTab).slice(0, 5);
  if (list.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'まだ記録なし — 一番乗りに！';
    scoreboardList.appendChild(li);
    return;
  }
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const li = document.createElement('li');
    if (highlightRecord && r.date === highlightRecord.date && r.score === highlightRecord.score) {
      li.className = 'you';
    }
    li.innerHTML = `
      <span class="score-rank">${i + 1}</span>
      <span><b>${r.score}</b> <span class="score-meta">pt</span></span>
      <span class="score-kills">${r.kills} kills</span>
      <span class="score-meta">${formatSurvivedMs(r.survivedMs)}</span>
    `;
    scoreboardList.appendChild(li);
  }
}

function bindScoreboardTabs() {
  for (const tab of scoreboardTabs) {
    tab.addEventListener('click', () => {
      scoreboardTab = tab.dataset.tab;
      for (const t of scoreboardTabs) t.classList.toggle('selected', t === tab);
      const list = getScores(scoreboardTab).slice(0, 5);
      scoreboardList.innerHTML = '';
      if (list.length === 0) {
        const li = document.createElement('li');
        li.className = 'empty';
        li.textContent = 'まだ記録なし';
        scoreboardList.appendChild(li);
        return;
      }
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        const li = document.createElement('li');
        li.innerHTML = `
          <span class="score-rank">${i + 1}</span>
          <span><b>${r.score}</b> <span class="score-meta">pt</span></span>
          <span class="score-kills">${r.kills} kills</span>
          <span class="score-meta">${formatSurvivedMs(r.survivedMs)}</span>
        `;
        scoreboardList.appendChild(li);
      }
    });
  }
}

function renderGameoverScoreboard(mode, highlightRecord) {
  gameoverScoreList.innerHTML = '';
  const list = getScores(mode).slice(0, 5);
  if (list.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = '記録なし';
    gameoverScoreList.appendChild(li);
    return;
  }
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    const li = document.createElement('li');
    if (highlightRecord && r.date === highlightRecord.date && r.score === highlightRecord.score) {
      li.className = 'you';
    }
    li.innerHTML = `
      <span class="score-rank">${i + 1}</span>
      <span><b>${r.score}</b> <span class="score-meta">pt</span></span>
      <span class="score-kills">${r.kills} kills</span>
      <span class="score-meta">${formatSurvivedMs(r.survivedMs)}</span>
    `;
    gameoverScoreList.appendChild(li);
  }
}

const ABILITY_INFO = {
  flame_colonel:  { label: 'FLAME',   desc: '指パッチン → 火球' },
  pink_alchemist: { label: 'BOLT',    desc: '開いた掌 → 魔法弾連射' },
  martial_artist: { label: 'STAND',   desc: 'こぶしを突き出す → スタンドの連打（近距離）' },
  sword_kirito:   { label: 'SLASH',   desc: '剣を振り下ろすと斬撃が飛ぶ' },
  shadow_user:    { label: 'SHIKI',   desc: '手印で式神召喚（玉犬/鵺/蝦蟇）/ こぶしで近接' }
};

const DIFFICULTY = {
  flame_colonel:  { spawnInterval: 1.85, maxConcurrent: 0.55 },
  pink_alchemist: { spawnInterval: 0.85, maxConcurrent: 1.10 },
  martial_artist: { spawnInterval: 1.05, maxConcurrent: 0.90 },
  sword_kirito:   { spawnInterval: 1.00, maxConcurrent: 1.00 },
  shadow_user:    { spawnInterval: 1.00, maxConcurrent: 1.05 }
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = createScene();
const camera = createCamera();
scene.add(camera);

const gunView = new CharacterViewModel(camera);
gunView.setVisible(true);
const effects = new Effects(scene);

const audio = new AudioBus();
const handTracker = new HandTracker();
const poseClassifier = new PoseClassifier();
const calibration = new Calibration();
const gameState = new GameState();
const weaponSys = new WeaponSystem(audio, gunView);
const zombieSpawner = new ZombieSpawner(scene, camera);
const hud = new HUD();
const reticle = new Reticle();
const handOverlay = new HandStatusOverlay(video, selectedCharacter);
const raycaster = new THREE.Raycaster();
const playerPos = new THREE.Vector3(0, CONFIG.PLAYER.EYE_HEIGHT, 0);
const abilitySystem = new AbilitySystem({ audio, effects, gunView, camera, raycaster });
const ultimateSystem = new UltimateSystem({ effects, camera, audio });
const shikigamiManager = new ShikigamiManager(scene, effects);
abilitySystem.setCharacters(effectiveCharacters());
gunView.setCharacters(effectiveCharacters());
abilitySystem.onFire = (kind, slot /*, pose */) => {
  reticle.flash();
  handOverlay.notifySnapFired();
  gunView.triggerFire?.(kind, slot);
};

window.addEventListener('resize', () => handleResize(camera, renderer));

const CALIB_STEPS = [
  {
    name: 'extended',
    title: 'キャリブレーション 1/2',
    instruction: '手を開いた状態（パーの形）で正面にかざしてください'
  },
  {
    name: 'flexed',
    title: 'キャリブレーション 2/2',
    instruction: '親指と中指を軽くくっつけた「指パッチン直前」のポーズをキープ'
  }
];

let currentCalibStepIdx = 0;
let bootMode = 'idle';

// Front-loaded camera/mic permission + MediaPipe load. Kicked off as soon as the
// title screen is shown so both permission prompts appear at display time and
// everything is ready by the time the player presses Start (no tempo break).
let bootPromise = null;

async function prewarm() {
  const videoConstraints = { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' };
  let stream;
  try {
    // Request camera + microphone together so both permission prompts appear up
    // front. The mic is only needed for the ultimate's voice chanting (Web
    // Speech API), which opens its own capture later — so we just front-load the
    // permission here and release the audio track immediately.
    stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: true });
  } catch (e) {
    // Mic denied/unavailable — fall back to camera only so the game still runs
    // (voice chant degrades to the Space-key fallback).
    stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
  }
  video.srcObject = stream;
  await video.play();
  // We don't consume the audio stream directly; stop it so the mic isn't held
  // open until the player actually starts chanting.
  for (const track of stream.getAudioTracks()) track.stop();

  await handTracker.init(video);

  // Optional rigged enemy monsters (public/models/monsters/). Non-fatal: if
  // absent/failed, zombies fall back to the procedural mesh.
  await preloadZombieModel().catch(() => {});

  // Optional Nature-asset background (public/models/nature/). Non-fatal: if it
  // fails, the procedural props stay.
  await loadNatureMap(scene).catch(() => {});

  // Shikigami models for the 式神使い (public/models/shikigami/). Non-fatal.
  await preloadShikigami().catch(() => {});
}

function startPrewarm() {
  if (!bootPromise) {
    bootPromise = prewarm().catch((e) => {
      // Reset so a later Start press can retry the whole flow.
      bootPromise = null;
      throw e;
    });
  }
  return bootPromise;
}

async function startApp() {
  startOverlay.style.display = 'none';
  // AudioContext must be unlocked from the user gesture (the Start click).
  audio.unlock();

  hud.showBanner('読み込み中...', 5000);
  try {
    // Resolves instantly if the title-screen prewarm already finished.
    await startPrewarm();
  } catch (e) {
    alert('カメラ／マイクの許可が必要です: ' + e.message);
    startOverlay.style.display = 'flex';
    return;
  }
  hud.showBanner('', 0);

  // Snap detection is calibration-free; skip the calibration flow entirely.
  // (The Calibration / GunViewModel code is kept for the legacy gun mode.)
  enterPlay();
}

async function startGestureDebug() {
  startOverlay.style.display = 'none';
  audio.unlock();
  hud.showBanner('読み込み中...', 5000);
  try {
    await startPrewarm();
  } catch (e) {
    alert('カメラの許可が必要です: ' + e.message);
    startOverlay.style.display = 'flex';
    return;
  }
  hud.showBanner('', 0);
  // Reset systems; force the ultimate to always be ready so gestures can be
  // tested without killing enemies. No spawner / no damage in this mode.
  poseClassifier.reset();
  abilitySystem.reset();
  ultimateSystem.reset();
  ultimateSystem.debugAlwaysReady = true;
  shikigamiManager.reset();
  const eff = effectiveCharacters();
  abilitySystem.setCharacters(eff);
  gunView.setCharacters(eff);
  gameState.setState(STATE.BOOTING);
  gestureDebug = true;
  gestureDebugOverlay.style.display = 'flex';
}

function exitGestureDebug() {
  gestureDebug = false;
  ultimateSystem.debugAlwaysReady = false;
  ultimateSystem.abort();
  shikigamiManager.reset();
  gestureDebugOverlay.style.display = 'none';
  startOverlay.style.display = 'flex';
  renderScoreboard();
}

function startCalibration() {
  calibration.reset();
  currentCalibStepIdx = 0;
  gameState.setState(STATE.CALIBRATING);
  calibOverlay.style.display = 'flex';
  enterCalibrationStep(0);
}

function enterCalibrationStep(idx) {
  if (idx >= CALIB_STEPS.length) {
    finishCalibration();
    return;
  }
  currentCalibStepIdx = idx;
  const step = CALIB_STEPS[idx];
  calibTitle.textContent = step.title;
  calibInstruction.textContent = step.instruction;
  calibStep.textContent = `Step ${idx + 1} / ${CALIB_STEPS.length}`;
  calibProgressBar.style.width = '0%';
  calibStatus.textContent = '手をかざしてください...';
  calibration.startStep(step.name);
  calibSkipBtn.style.display = 'inline-block';
}

function finishCalibration() {
  const profile = calibration.buildProfile();
  poseClassifier.setProfile(profile);
  calibOverlay.style.display = 'none';
  hud.showBanner('校正完了！', 1500);
  enterPlay();
}

function updateAbilityHint() {
  const eff = effectiveCharacters();
  const lInfo = ABILITY_INFO[eff.left] || ABILITY_INFO.flame_colonel;
  const rInfo = ABILITY_INFO[eff.right] || ABILITY_INFO.flame_colonel;
  if (handMode === 'same' || eff.left === eff.right) {
    hud.setAbility(rInfo.label);
  } else {
    hud.setAbility(`${lInfo.label} / ${rInfo.label}`);
  }
}

function combinedDifficulty() {
  const eff = effectiveCharacters();
  const dl = DIFFICULTY[eff.left] || { spawnInterval: 1, maxConcurrent: 1 };
  const dr = DIFFICULTY[eff.right] || { spawnInterval: 1, maxConcurrent: 1 };
  if (handMode === 'same' || eff.left === eff.right) {
    return dr;
  }
  // Dual: average the multipliers (combined firepower / threat).
  return {
    spawnInterval: (dl.spawnInterval + dr.spawnInterval) / 2,
    maxConcurrent: (dl.maxConcurrent + dr.maxConcurrent) / 2
  };
}

function enterPlay() {
  poseClassifier.reset();
  zombieSpawner.reset();
  zombieSpawner.setDifficultyMultipliers(combinedDifficulty());
  const eff = effectiveCharacters();
  abilitySystem.setCharacters(eff);
  abilitySystem.reset();
  ultimateSystem.reset();
  shikigamiManager.reset();
  gunView.setCharacters(eff);
  gameState.setMode(selectedMode);
  gameState.startGame(performance.now());
  zombieSpawner.start(performance.now());
  if (modeBadge) {
    modeBadge.textContent = gameState.isEndless() ? 'ENDLESS' : 'TIMED 3:00';
  }
  updateAbilityHint();
  const lInfo = ABILITY_INFO[eff.left] || ABILITY_INFO.flame_colonel;
  const rInfo = ABILITY_INFO[eff.right] || ABILITY_INFO.flame_colonel;
  if (handMode === 'same' || eff.left === eff.right) {
    hud.showBanner(`${rInfo.label} — ${rInfo.desc}`, 2400);
  } else {
    hud.showBanner(`L:${lInfo.label} / R:${rInfo.label}`, 2400);
  }
}

function showGameOver(nowMs, victory = false) {
  ultimateSystem.abort();
  shikigamiManager.reset();
  gameoverTitle.textContent = victory ? 'MISSION COMPLETE' : 'GAME OVER';
  gameoverTitle.classList.toggle('gameover-victory', victory);
  const survivedMs = gameState.survivedMs(nowMs);
  finalTime.textContent = gameState.formatSurvived(nowMs);
  finalKills.textContent = gameState.kills;

  const submitMode = gameState.isEndless() ? 'endless' : 'timed';
  const eff = effectiveCharacters();
  const submitChar = (handMode === 'same' || eff.left === eff.right)
    ? eff.right
    : `${eff.left}+${eff.right}`;
  const submission = submitScore({
    kills: gameState.kills,
    survivedMs,
    mode: submitMode,
    character: submitChar,
    cleared: victory
  });
  finalScore.textContent = submission.record.score;

  if (gameoverCause) {
    if (victory) {
      gameoverCause.textContent = '原因: 制限時間を生き延びた！';
    } else if (gameState.isEndless()) {
      gameoverCause.textContent = '原因: HP 0 — ゾンビに囲まれた';
    } else {
      gameoverCause.textContent = '原因: HP 0 — 時間内に倒れた';
    }
  }

  if (gameoverRank) {
    gameoverRank.classList.toggle('new-best', !!submission.isNewBest);
    if (submission.isNewBest) {
      gameoverRank.textContent = `🔥 NEW HIGH SCORE — #1`;
    } else if (submission.inTop) {
      gameoverRank.textContent = `ランクイン！ #${submission.rank}`;
    } else {
      gameoverRank.textContent = `ランク外（トップ10入りならず）`;
    }
  }

  renderGameoverScoreboard(submitMode, submission.record);
  gameoverOverlay.style.display = 'flex';
  audio.play(victory ? 'weaponSwap' : 'gameOver');
}

function restart() {
  gameoverOverlay.style.display = 'none';
  enterPlay();
}

function backToTitle() {
  ultimateSystem.abort();
  gameoverOverlay.style.display = 'none';
  startOverlay.style.display = 'flex';
  gameState.setState(STATE.BOOTING);
  renderScoreboard();
}

startBtn.addEventListener('click', () => {
  bootMode = 'fresh';
  startApp();
});

recalibrateBtn.addEventListener('click', () => {
  Calibration.clearStoredProfile();
  bootMode = 'recalibrate';
  startApp();
});

if (gestureDebugBtn) gestureDebugBtn.addEventListener('click', startGestureDebug);
if (gestureDebugExit) gestureDebugExit.addEventListener('click', exitGestureDebug);

calibSkipBtn.addEventListener('click', () => {
  calibration.finishStep();
  enterCalibrationStep(currentCalibStepIdx + 1);
});

// Space advances the current chant verse — fallback when voice recognition is
// unavailable or struggles with the archaic incantation.
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.key === ' ') {
    if (gameState.state === STATE.PLAYING) {
      ultimateSystem.fallbackAdvance();
      e.preventDefault();
    }
  }
});

restartBtn.addEventListener('click', restart);

if (backToTitleBtn) {
  backToTitleBtn.addEventListener('click', backToTitle);
}

if (scoresClearBtn) {
  scoresClearBtn.addEventListener('click', () => {
    if (confirm('ハイスコアをすべて消去しますか？')) {
      clearScores();
      renderScoreboard();
    }
  });
}

function updateGestureReadout(pose) {
  if (!gestureDebugReadout) return;
  const b = (v) => (v ? '✅' : '・');
  const n = (v) => (v ?? 0).toFixed(2);
  const L = pose.left || {};
  const R = pose.right || {};
  gestureDebugReadout.textContent =
`GESTURE DEBUG  (敵なし)
検出: ${b(pose.present)}   手の数: ${pose.handCount ?? 0}
raw: ${pose.rawHands || '-'}

── 両手 ──
合掌 PUSH : ${b(pose.twoHandPush)}
召喚 SUMMON: ${b(pose.summonPose)}   palmUp  L:${n(L.palmUp)}  R:${n(R.palmUp)}

── 手印 ──
玉犬 GYOKU : ${b(pose.gyokuken)}
鵺   NUE   : ${b(pose.nue)}
蝦蟇 GAMA  : ${b(pose.gama)}
${pose.signDebug || ''}

       　 L    R
grip(グー): ${b(L.gripPose)}    ${b(R.gripPose)}
palm(パー): ${b(L.openPalm)}    ${b(R.openPalm)}
point     : ${b(L.pointingIndex)}    ${b(R.pointingIndex)}
指さしcam : ${b(L.pointAtCamera)}    ${b(R.pointAtCamera)}
snap(溜め): ${b(L.snapPrimed)}    ${b(R.snapPrimed)}`;
}

let lastFrame = performance.now();

function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  const result = handTracker.detect(now);

  if (gestureDebug) {
    const pose = poseClassifier.classify(result, now);
    if (pose.aimNDC) reticle.setNDC(pose.aimNDC);
    const handPosed = pose.snapPrimed || pose.openPalm || pose.pointingIndex ||
      pose.pistolPose || pose.gripPose || pose.twoHandPush || pose.summonPose || pose.pointAtCamera;
    handOverlay.setSnapPrimed(handPosed);
    handOverlay.draw(result);
    gunView.setSnapPrimed?.(pose.left?.snapPrimed, 'left');
    gunView.setSnapPrimed?.(pose.right?.snapPrimed, 'right');
    // Run abilities + ultimate against an empty field so effects show but no
    // enemies spawn and no damage is taken.
    abilitySystem.update(pose, now, dt, { zombies: [], gameState, shikigami: shikigamiManager });
    shikigamiManager.update(dt, now, [], playerPos, gameState);
    ultimateSystem.update(pose, now, { zombies: [], gameState, characters: effectiveCharacters(), shikigami: shikigamiManager });
    ultimateSystem.updateTimeStopUI(now, gameState);
    updateGestureReadout(pose);
  } else if (gameState.state === STATE.CALIBRATING) {
    handOverlay.setSnapPrimed(false);
    handOverlay.draw(result);
    const status = calibration.feedFrame(result);
    calibProgressBar.style.width = `${(status.progress || 0) * 100}%`;
    calibStatus.textContent = status.status;
    if (status.done) {
      calibration.finishStep();
      setTimeout(() => enterCalibrationStep(currentCalibStepIdx + 1), 250);
    }
  } else if (gameState.state === STATE.PLAYING) {
    const pose = poseClassifier.classify(result, now);
    if (pose.aimNDC) reticle.setNDC(pose.aimNDC);

    const handPosed = pose.snapPrimed || pose.openPalm || pose.pointingIndex || pose.pistolPose || pose.gripPose || pose.twoHandPush;
    handOverlay.setSnapPrimed(handPosed);
    handOverlay.draw(result);
    gunView.setSnapPrimed?.(pose.left?.snapPrimed, 'left');
    gunView.setSnapPrimed?.(pose.right?.snapPrimed, 'right');

    abilitySystem.update(pose, now, dt, { zombies: zombieSpawner.zombies, gameState, shikigami: shikigamiManager });

    shikigamiManager.update(dt, now, zombieSpawner.zombies, playerPos, gameState);

    ultimateSystem.update(pose, now, {
      zombies: zombieSpawner.zombies,
      gameState,
      characters: effectiveCharacters(),
      shikigami: shikigamiManager
    });
    ultimateSystem.updateTimeStopUI(now, gameState);

    zombieSpawner.update(dt, now, playerPos, gameState, audio, shikigamiManager);

    gameState.checkTimeLimit(now);

    if (gameState.state === STATE.DEAD) {
      showGameOver(now, false);
    } else if (gameState.state === STATE.CLEARED) {
      showGameOver(now, true);
    } else if (gameState.hp < gameState.maxHp && now - gameState.lastDamageTimeMs < 50) {
      hud.flashDamage();
      audio.play('playerHurt');
    }

    if (damageVignette) {
      const sinceDmg = now - gameState.lastDamageTimeMs;
      damageVignette.classList.toggle('hit', sinceDmg < 120);
      damageVignette.classList.toggle('sustained', sinceDmg < 600 && gameState.hp < gameState.maxHp * 0.4);
    }

    hud.update(gameState, abilitySystem, now, pose);
  } else if (gameState.state === STATE.DEAD || gameState.state === STATE.CLEARED) {
    handOverlay.setSnapPrimed(false);
    handOverlay.draw(result);
    hud.update(gameState, abilitySystem, now, null);
  } else {
    handOverlay.setSnapPrimed(false);
    handOverlay.draw(result);
  }

  effects.update(dt, { zombies: zombieSpawner.zombies, camera });
  gunView.update(dt);
  renderer.render(scene, camera);

  // Drive the start-screen motion demo whenever the start overlay is visible.
  if (handDemo && startOverlay && startOverlay.style.display !== 'none') {
    handDemo.step();
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame((t) => {
  lastFrame = t;
  requestAnimationFrame(loop);
});

buildCharacterCards();
bindHandModeCards();
bindModeCards();
bindScoreboardTabs();
renderScoreboard();
handDemo?.setCharacter(handMode === 'same' ? selectedCharacter : selectedRight);
handDemo?.step();

// Title screen is up — front-load camera/mic permission + MediaPipe now so the
// player grants both before pressing Start and the game starts instantly.
// (Errors here are non-fatal; Start retries and surfaces any problem then.)
startPrewarm().catch(() => {});
