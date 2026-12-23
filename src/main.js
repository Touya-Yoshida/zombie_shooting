// 起動、画面の行き来、毎フレームの順番
import './input/offline.js';
import * as THREE from 'three';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { Stage } from './render/Stage.js';
import { Post } from './render/Post.js';
import { Fx } from './render/Fx.js';
import { HandRig } from './render/HandRig.js';
import { load, loadAll, cloneModel } from './render/models.js';
import { HandTracker } from './input/HandTracker.js';
import { GestureEngine } from './input/GestureEngine.js';
import { MouseInput } from './input/MouseInput.js';
import { SpeechChant } from './input/SpeechChant.js';
import { Audio } from './audio/Audio.js';
import { Game } from './game/Game.js';
import { Dojo } from './game/Dojo.js';
import { GATE } from './game/Course.js';
import { Enemy, KINDS } from './game/Enemy.js';
import { submitScore } from './game/HighScores.js';
import { getUltimate } from './game/Spells.js';
import { UI } from './ui/UI.js';
import { Avatar } from './ui/Avatar.js';
import { CHARS } from './ui/chars.js';

const $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search), IDS = Object.keys(CHARS), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const read = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } };
const set = read('shikabane_set_v1', { vol: .8, sens: 1.1, assist: 1, q: 'auto', calm: matchMedia('(prefers-reduced-motion: reduce)').matches, av: true, hand: 'act', debug: false, dojo: false });
const pick = read('flame_alchemist_select_v1', {}); const chars = { left: CHARS[pick.left] ? pick.left : IDS[0], right: CHARS[pick.right] ? pick.right : CHARS[pick.character] ? pick.character : IDS[0] };

const ui = new UI(), audio = new Audio(), canvas = $('#three');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.setPixelRatio(1); renderer.info.autoReset = false;
const stage = new Stage(renderer), post = new Post(renderer), hands = { left: new HandRig('left'), right: new HandRig('right') }, engine = new GestureEngine(), mouse = new MouseInput(canvas), speech = new SpeechChant();
let fx, game, dojo, avatar, tracker = null, inp = mouse, screen = 'load', paused = false, mode = 'timed', hero = null, back = 'title', busy = false;

// ---- 画質 ----
const TOUCH = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', TOUCH); ui.touch = TOUCH;
let tier = set.q === 'auto' ? (TOUCH ? 1 : 2) : +set.q, ema = 14, hold = 0; if (Q.has('q')) tier = +Q.get('q');
const RATIO = [.62, .85, 1];
function resize() { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, [1, 1.25, 1.6][tier]); post.samples = [0, 2, 4][tier]; post.levels = tier ? 5 : 4; renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false); post.setSize(w, h, dpr * RATIO[tier]); const c = stage.camera; c.aspect = w / h; c.fov = c.aspect < 1 ? 74 : c.aspect < 1.4 ? 62 : 55; c.updateProjectionMatrix(); ui.size(w, h, Math.min(2, devicePixelRatio || 1)); }
function quality(q) { tier = q; stage.quality(q); if (fx) fx.p.cap = [700, 1400, 2400][q]; resize(); }
function watch(real) { if (set.q !== 'auto' || Q.has('q') || document.hidden) return; ema += (Math.min(80, real * 1000) - ema) * .03; if (tracker?.stats.ms > 48 && tier > 0 && !watch.gave) { watch.gave = true; quality(tier - 1); hold = 6; } /* 認識が遅い時は描画を譲る */ hold -= real; if (hold > 0) return; if (ema > 21 && tier > 0) { quality(tier - 1); hold = 6; ema = 15; } }

// ---- 題字 ----
const show = (n) => { screen = n; ui.screen(n); $('#cam').classList.toggle('on', !!tracker && ['', 'prep', 'pause'].includes(n)); };
async function heroIn(id) {
  const token = (heroIn.k = (heroIn.k || 0) + 1), m = await load(CHARS[id].hero); if (token !== heroIn.k) return; if (hero) stage.scene.remove(hero.o); const o = cloneModel(m); o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; q.frustumCulled = false; } }); const mix = new THREE.AnimationMixer(o), idle = mix.clipAction(m.clips.idle), cast = mix.clipAction(m.clips.cast); cast.setLoop(THREE.LoopOnce); cast.clampWhenFinished = true; idle.play(); const enter = heroIn.k > 1; if (enter) { cast.play(); idle.setEffectiveWeight(0); }
  o.position.set(-.12, 0, -3.1); o.rotation.y = .14; o.scale.setScalar(1.06); hero = { o, mix, id, t: 0, blend: enter ? (t) => { const d = m.clips.cast.duration, w = Math.min(1, Math.max(0, (t - d + .5) / .5)), k = w * w * (3 - 2 * w); idle.setEffectiveWeight(k); cast.setEffectiveWeight(1 - k); } : null }; stage.scene.add(o); o.visible = screen !== '' && screen !== 'result'; if (heroIn.k > 1) { const p = V(-.12, 1, -3); if (id === 'flame_colonel') fx.embers(p, 40, 0xff8a3a, 1.4); if (id === 'pink_alchemist') fx.petals(p, 34, .7); if (id === 'martial_artist') fx.impact(p, 0x4af0c4, 1.4); if (id === 'sword_kirito') fx.cutLine(V(0, 1.2, -2.6), .5, 0x58c8ff, 4, .5); if (id === 'shadow_user') fx.ink(V(-.12, 0, -3), 1.7, 1.7); fx.light(p.add(V(.6, .4, .9)), CHARS[id].color, 9, 7); }
}
function describe(id) { const c = CHARS[id], w = $('.who'); w.style.setProperty('--c', c.color); $('#who-name').textContent = c.name; $('#who-role').textContent = c.role; $('#who-move').textContent = c.move; $('#who-tip').textContent = c.tip; }
function picks() {
  for (const s of ['left', 'right']) { const f = $(`#pick-${s}`); for (const id of IDS) { const c = CHARS[id], l = document.createElement('label'); l.className = 'tok'; l.title = c.name; l.style.setProperty('--c', c.color); l.innerHTML = `<input type="radio" name="p-${s}" value="${id}" aria-label="${c.name}"><span aria-hidden="true">${c.mark}</span>`; const i = l.firstChild; i.checked = chars[s] === id; i.addEventListener('change', () => { choose(s, id); audio.unlock(); audio.play('ui'); }); f.append(l); } }
  $('#same').checked = chars.left === chars.right; $('#same').addEventListener('change', (e) => { if (e.target.checked) choose('right', chars.right); });
}
function choose(s, id) { chars[s] = id; if ($('#same').checked) chars.left = chars.right = id; for (const q of ['left', 'right']) for (const i of document.getElementsByName(`p-${q}`)) i.checked = i.value === chars[q]; write('flame_alchemist_select_v1', { ...pick, character: chars.right, ...chars }); describe(id); heroIn(id); }
function title() { paused = false; dojo.close(); game.stop(); game._reset('timed'); stage.travel(GATE); mouse.on = false; stage.dawn = .1; show('title'); describe(chars.right); if (hero) hero.o.visible = true; audio.music('title'); }

// ---- 始める ----
async function equip() { await Promise.all([...['left', 'right'].map((s) => hands[s].set(chars[s])), avatar.set(chars.right)]); game.chars = { ...chars }; mouse.chars = { ...chars }; $('#signs').hidden = inp !== mouse || !Object.values(chars).includes('shadow_user'); }
const awake = async () => { try { if (!awake.l || awake.l.released) awake.l = await navigator.wakeLock?.request('screen'); } catch { /* 非対応でも遊べる */ } }; // 手だけで遊ぶ間に画面が消えないように
async function begin(kind) { if (busy) return; busy = true; audio.unlock(); awake(); if (TOUCH && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); try { if (!warm.done) { show('prep'); prep('屍が起きるのを待っています', '', .8); await warm.p; } await equip(); if (hero) hero.o.visible = false; mouse.on = inp === mouse; $('#avatar').hidden = !set.av; show(''); if (kind === 'dojo') { game.start('timed', dojo); await dojo.begin(chars, () => { set.dojo = true; write('shikabane_set_v1', set); begin('play'); }); } else { dojo.close(); audio.play('go'); game.start(mode, null, kind === 'cont' ? cont : null); } } finally { busy = false; } }
const next = () => begin(set.dojo || Q.has('skip') ? 'play' : 'dojo');
const prep = (h, p, k) => { $('#prep-h').textContent = h; $('#prep-p').textContent = p; $('#prep .bar').hidden = k == null; $('#prep .bar i').style.setProperty('--k', k || 0); };
async function camera(go) {
  audio.unlock(); inp = engine; if (tracker && !tracker.stopped) return go(); show('prep'); prep('カメラを使います', '手の動きを読み取るためです。映像はこの端末の中だけで使い、保存も送信もしません。', .15); const t = tracker = new HandTracker(); const live = () => tracker === t && screen === 'prep';
  try { await t.openCamera($('#video')); } catch (e) { tracker = null; t.stop(); if (screen !== 'prep') return; const n = e?.name; prep('カメラを使えません', n === 'NotAllowedError' ? 'ブラウザーのアドレス欄にある鍵の印から、カメラを許可してください。マウスでも同じ技で遊べます。' : n === 'NotFoundError' ? 'カメラが見つかりません。つなぐか、マウスで遊んでください。' : 'ほかのアプリがカメラを使っているかもしれません。閉じてから、もう一度お試しください。'); return; }
  if (!live()) { t.stop(); return; } $('#cam').style.aspectRatio = `${$('#video').videoWidth || 4} / ${$('#video').videoHeight || 3}`; $('#cam').classList.add('on'); prep('手を覚えています', '初めての時は十数秒かかります。', .5);
  if (speech.supported && !Q.has('nomic')) { prep('マイクを使います', '奥義を声で唱えるためです。声の聞き取りはブラウザーの音声認識が行います。許可しなくても、手の形だけで唱えられます。', .55); try { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); m.getTracks().forEach((q) => q.stop()); camera.mic = true; } catch { camera.mic = false; } prep('手を覚えています', '初めての時は十数秒かかります。', .7); }
  t.onFrame = (f) => { engine.push(f); }; t.onLost = () => { tracker = null; pause(true); ui.advice('カメラが外れました。つなぎ直してから、題字に戻って始めてください。'); };
  try { await t.init(); } catch (e) { console.error(e); tracker = null; t.stop(); if (screen === 'prep') prep('手を読み取れません', '通信を確かめて、ページを開き直してください。マウスでも遊べます。'); return; } if (!live()) { t.stop(); return; } prep('手が見えました', '', 1); go();
}
function ultKey() { if (screen !== '') return; if (game.ult) game.nextVerse(); else game.beginUlt(getUltimate(chars.right)); }
function useMouse() { audio.unlock(); inp = mouse; if (tracker) { tracker.stop(); tracker = null; } next(); }
function pause(p) { if (screen !== '' && screen !== 'pause' || !game.running && p) return; paused = p; audio.pause(p); show(p ? 'pause' : ''); }
let cont = null; // 倒れた陣から、得点を半分にして続ける
function finish(r) { cont = r.clear ? null : { i: r.wave, loop: r.loop, waves: r.waves, score: Math.floor(r.score / 20) * 10 }; const rec = submitScore(r); mouse.on = false; ui.result(r, rec); finish.mark = rec.record.date; finish.t = performance.now(); const m = cont ? $('#cont') : $('#again'), o = cont ? $('#again') : $('#cont'); $('#cont').hidden = !cont; $('#again').textContent = cont ? 'はじめから' : inp === engine ? '手を合わせて、もう一夜' : 'もう一夜'; $('#cont').textContent = inp === engine ? '手を合わせて、この陣から続ける' : 'この陣から続ける'; for (const [e, y] of [[m, true], [o, false]]) { e.classList.toggle('main', y); e.toggleAttribute('data-focus', y); } show('result'); if (!r.clear) audio.music('title'); else audio.music('dawn'); }
function openSet(from) { back = from; for (const [k, i] of [['vol', 's-vol'], ['sens', 's-sens'], ['assist', 's-assist'], ['q', 's-q'], ['hand', 's-hand']]) $(`#${i}`).value = set[k]; $('#s-calm').checked = set.calm; $('#s-av').checked = set.av; $('#s-debug').checked = set.debug; show('set'); }
function apply() { audio.volume(set.vol); engine.sensitivity = set.sens; game.assist = set.assist; fx.reduced = post.reduced = set.calm; $('#debug').hidden = !set.debug; $('#avatar').hidden = !set.av; for (const s in hands) hands[s].when = set.hand; write('shikabane_set_v1', set); }

function wire() {
  const on = (s, f, e = 'click') => $(s).addEventListener(e, f), snd = () => { audio.unlock(); audio.play('ui', { n: 1 }); };
  on('#start', () => camera(next)); on('#ult', (e) => { e.currentTarget.blur(); ultKey(); }); for (const b of document.querySelectorAll('#signs button')) b.addEventListener('pointerdown', () => mouse.sign(b.dataset.k)); on('#mouse', useMouse); on('#prep-mouse', useMouse); on('#prep-back', () => { tracker?.stop(); tracker = null; title(); }); on('#to-dojo', () => { set.dojo = false; tracker || inp === engine ? camera(next) : (inp = mouse, begin('dojo')); }); on('#to-scores', () => { snd(); ui.board('timed', finish.mark); show('scores'); }); on('#to-set', () => { snd(); openSet('title'); }); on('#scores-back', () => title()); on('#set-back', () => (back === 'pause' ? show('pause') : title())); on('#pause-btn', () => pause(true)); on('#resume', () => pause(false)); on('#pause-title', () => { audio.pause(false); title(); }); on('#pause-set', () => openSet('pause')); on('#again', () => begin('play')); on('#cont', () => begin('cont')); on('#res-title', title); on('#dojo-skip', () => dojo.next()); on('#dojo-end', () => dojo.finish());
  for (const i of document.getElementsByName('mode')) i.addEventListener('change', () => { mode = i.value; }); for (const i of document.getElementsByName('tab')) i.addEventListener('change', () => ui.board(i.value, finish.mark));
  const inpt = (s, k, f) => on(s, (e) => { set[k] = f(e.target); if (k === 'q') quality(set.q === 'auto' ? 2 : +set.q); apply(); if (k === 'vol') { audio.unlock(); audio.play('snap', { k: .4 }); } }, 'input'); inpt('#s-vol', 'vol', (e) => +e.value); inpt('#s-sens', 'sens', (e) => +e.value); inpt('#s-assist', 'assist', (e) => +e.value); inpt('#s-q', 'q', (e) => e.value); inpt('#s-hand', 'hand', (e) => e.value); inpt('#s-calm', 'calm', (e) => e.checked); inpt('#s-av', 'av', (e) => e.checked); inpt('#s-debug', 'debug', (e) => e.checked);
  addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (document.hidden && screen === '') pause(true); });
  addEventListener('keydown', (e) => { if (e.code === 'Escape') { if (screen === '') pause(true); else if (screen === 'pause') pause(false); else if (screen === 'scores' || screen === 'set') $(`#${screen} .row button`).click(); } if (e.code === 'Space' && screen === '') { e.preventDefault(); if (!e.repeat) ultKey(); } if (e.code === 'KeyP' && screen === '') pause(true); });
  game.onEnd = finish; game.onChant = (s) => { if (s && inp === engine && camera.mic) { speech.onTranscript = (t) => game.heard(t); speech.start(); } else speech.stop(); }; game.onVerse = () => speech.resetSegment();
}

// ---- 毎フレーム ----
const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]], bc = $('#bones').getContext('2d');
function bones() { bc.clearRect(0, 0, 320, 240); for (const s of ['left', 'right']) { const h = engine[s]; if (!h.present || !h.image) continue; bc.strokeStyle = bc.fillStyle = CHARS[chars[s]].color; bc.globalAlpha = h.ghost ? .35 : 1; bc.lineWidth = 4; bc.lineJoin = 'round'; for (const b of BONES) { bc.beginPath(); b.forEach((i, n) => { const p = h.image[i]; n ? bc.lineTo(p.x * 320, p.y * 240) : bc.moveTo(p.x * 320, p.y * 240); }); bc.stroke(); } bc.globalAlpha = 1; } }
const cam = stage.camera, look = V(), want = V(), focusP = V(); const ahead = V(); let walkK = 0, last = performance.now(), adv = 0, dbg = 0, par = { x: 0, y: 0 };
function frame(now) {
  requestAnimationFrame(frame); let real = Math.min(.1, (now - last) / 1000); last = now; if (real <= 0) return; watch(real); renderer.info.reset(); mouse.update(real); const t = now / 1000, playing = screen === ''; let dt = real;
  if (!paused) {
    const ev = inp.drain(); if (playing) { for (const e of ev) game.handle(e); if (dojo.step) dojo.update(real, inp); dt = game.update(real, inp, performance.now()); } else if (screen === 'result') { if (inp === engine && now - finish.t > 1800 && ev.some((e) => e.type === 'clap')) begin(cont ? 'cont' : 'play'); dt = game.update(real, inp, now); }
    for (const s of ['left', 'right']) hands[s].update(real, playing && !game.over ? (inp === mouse && s === 'left' && chars.left === chars.right && !mouse.down.left ? null : inp[s]) : null, game.hand[s].aim, t, cam.aspect); if (hero?.o.visible) { hero.t += real; hero.blend?.(hero.t); hero.mix.update(real); }
  } else dt = 0;
  // カメラ: 題字は人物へ寄り、戦闘では狙いへわずかに傾く
  const r = mouse.raw || par; par.x += (r.x - par.x) * Math.min(1, real * 3); par.y += (r.y - par.y) * Math.min(1, real * 3); const B = cam.position; if (hero?.o.visible) { want.set(.10 + par.x * .16, 1.16 + par.y * .06, .05); focusP.set(.02, 1.22, -3.1); } else { const a = game.hand.right.aim, b = game.hand.left.aim, n = inp.right.present && inp.left.present && inp !== mouse ? .5 : 1, ax = inp.right.present ? a.x * n + (n < 1 ? b.x * n : 0) : inp.left.present ? b.x : 0; const over = game.over === 'dead' ? Math.min(1, game.overT * .8) : 0, dawn = game.over === 'dawn' ? Math.min(1, game.overT / 4) : 0; const D = game.dir, go = game.running && !game.tut && !game.over ? Math.min(1, D.v / 3) : 0, m = set.calm ? .25 : 1; walkK += (go - walkK) * Math.min(1, real * 5); ahead.copy(stage.ahead(9)); want.set(ax * .10 + Math.sin(game.step * 3.1416) * .018 * walkK * m, 1.62 + Math.sin(game.breath * 1.5) * .006 - Math.abs(Math.sin(game.step * 3.1416)) * .045 * walkK * m - over * .95 + dawn * .12, .02); focusP.set(ax * .85 * (1 - walkK * .6) + ahead.x * .8 * walkK, 1.42 + ahead.y * .5 + over * .9 + dawn * 1.5, -8); }
  const k = 1 - Math.exp(-real * (playing ? 7 : 3)); if (!frame.on) { frame.on = true; B.copy(want); look.copy(focusP); } frame.p ||= B.clone(); frame.p.lerp(want, k); look.lerp(focusP, k); B.copy(frame.p); cam.up.set(game.over === 'dead' ? .12 * Math.min(1, game.overT) : 0, 1, 0).normalize(); cam.lookAt(look);
  const lit = hero?.o.visible ? 1 : 0; stage.key.intensity += (lit * 26 - stage.key.intensity) * Math.min(1, real * 4); stage.rim.intensity += (lit * 60 - stage.rim.intensity) * Math.min(1, real * 4); stage.key.visible = stage.rim.visible = lit > 0; stage.update(paused ? 0 : real); if (!paused) fx.update(dt, real); cam.updateMatrixWorld(); if (!paused && screen !== 'load') fx.dust(cam); if (!game.running) post.U.ink.value += ((screen === 'load' ? 1 : 0) - post.U.ink.value) * Math.min(1, real * 1.6); post.render(stage.scene, cam, paused ? 0 : real);
  if (playing) { ui.hud(game, inp, tracker); if (set.av) avatar.update(real, inp); audio.intensity(Math.min(1, game.enemies.filter((e) => e.alive).length / 9 + (game.combo > 9 ? .2 : 0))); } ui.draw(game, inp, real, playing && !game.over);
  if (tracker && (playing || screen === 'prep')) { bones(); if ((adv += real) > .4) { const s = playing ? engine.advice(tracker.light) : null; ui.adv = s && s === ui.advS ? (ui.adv || 0) + adv : 0; ui.advS = s; adv = 0; ui.advice(ui.adv > 1.1 ? s : ''); } } else if (inp === mouse) ui.advice('');
  if (set.debug && (dbg += real) > .15) { dbg = 0; const f = (h) => h.present ? `${h.pose || '-'} 開${+!!h.open} 握${+!!h.fist} 指${(h.ext || []).map((x) => x.toFixed(1)).join(' ')} 溜${(h.charge || 0).toFixed(2)} 速${(h.speed || 0).toFixed(1)}m/s 奥${(h.depth || 0).toFixed(2)}` : '見えない'; $('#debug').textContent = `左 ${f(inp.left)}\n右 ${f(inp.right)}\n両手 ${inp.two.clap ? '合掌 ' : ''}${inp.two.summon ? '拳 ' : ''}${inp.two.sign || ''}\n${tracker ? `認識 ${tracker.mode} ${tracker.stats.fps.toFixed(0)}fps ${tracker.stats.ms.toFixed(0)}ms 明るさ${(tracker.light ?? 0).toFixed(2)}` : 'マウス'}\n描画 ${(1000 / ema).toFixed(0)}fps 画質${tier} 面${(renderer.info.render.triangles / 1000 | 0)}千 命令${renderer.info.render.calls}`; }
}

// 初めて出た敵や技で止まらないよう、遊ぶ前に全部を一度描いておく
async function warm(M) {
  Object.assign(M, await loadAll([...Object.keys(KINDS), 'shiki_dog', 'shiki_bird', 'shiki_toad', 'shiki_giant'])); const es = Object.keys(KINDS).map((k, i) => Enemy.get(k, M[k], game).spawn({ x: i - 3, z: -9 })), p = V(0, 1, -6); for (const e of es) e.root.position.y = -50; fx.explode(p, .5); fx.petals(p, 4); fx.slash(p, V(0, 0, -1), 0, 0x58c8ff); fx.cutLine(p, 0, 0xffffff); fx.ink(p, 1); fx.lightning(p, V(1, 1, -6)); fx.pillar(p); fx.coffin(p); fx.circle(p, V(0, 0, 1), 0xffffff); fx.dome(p, 0x66ffd0); await renderer.compileAsync?.(stage.scene, cam); for (const e of es) for (const t of [e.mat.map, e.mat.normalMap, e.mat.roughnessMap, e.mat.emissiveMap]) if (t) renderer.initTexture(t); es.forEach((e) => e.free()); fx.clear(); warm.done = true;
}

async function boot() {
  const bar = $('#load i'), step = (k) => bar.style.setProperty('--k', k); await stage.build(); step(.25); fx = new Fx(stage, post); await fx.readyFist?.(); for (const s of ['left', 'right']) cam.add(hands[s].root); stage.scene.add(cam); step(.6); const M = {}; // 屍と式神は題字を見せてから読む
  game = new Game({ stage, post, fx, audio, ui, models: M, hands }); dojo = new Dojo(game, ui, stage, false); dojo.touch = TOUCH; Object.defineProperty(dojo, 'useCam', { get: () => inp === engine }); avatar = new Avatar($('#avatar')); picks(); wire(); quality(tier); apply(); await heroIn(chars.right); step(.9); await document.fonts.load('40px "Yuji Boku"', '屍祓').catch(() => {});
  if (TOUCH) { $('#mouse').textContent = '指で遊ぶ'; $('#prep-mouse').textContent = '指で遊ぶ'; }
  await renderer.compileAsync?.(stage.scene, cam); step(1);
  requestAnimationFrame(frame); title(); warm.p = warm(M).catch((e) => { console.error(e); ui.advice('通信が途切れました。ページを開き直してください。'); throw e; }); if (Q.has('mouse')) useMouse(); if (import.meta.env.DEV || Q.has('dbg')) window.__g = { game, engine, mouse, stage, post, fx, ui, dojo, audio, hands, renderer, chars, choose, begin, avatar, set, quality, get tracker() { return tracker; }, get hero() { return hero; }, tier: () => tier };
}
boot().catch((e) => { console.error(e); $('#load span').textContent = '読み込めませんでした。通信を確かめて、ページを開き直してください。'; });
