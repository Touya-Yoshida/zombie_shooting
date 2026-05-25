// Top-of-screen incantation UI for the ultimate. Deliberately thin/faint so it
// doesn't obscure gameplay, but readable. Built dynamically and attached to
// #hud. All elements are pointer-events:none.
//
// States it renders:
//  - charge pips (always, during play): how close the ultimate is to ready
//  - ready prompt: "🙏 合掌で詠唱" + spell name
//  - chanting: spell name, current verse (+ kana reading), progress, live
//    recognised transcript, and a Space-key hint
//  - cast flash: brief full-name banner + colour flash on activation

export class ChantOverlay {
  constructor() {
    const root = document.createElement('div');
    root.id = 'chant-overlay';
    root.innerHTML = `
      <div id="chant-flash"></div>
      <div id="chant-pips"><span class="chant-pips-label">奥義</span><span id="chant-pips-dots"></span></div>
      <div id="chant-panel">
        <div id="chant-spell-name"></div>
        <div id="chant-progress"></div>
        <div id="chant-verse"></div>
        <div id="chant-reading"></div>
        <div id="chant-transcript"></div>
        <div id="chant-hint"></div>
      </div>
      <div id="timestop-banner">
        <div id="timestop-text">「ザ・ワールド」 時よ止まれ</div>
        <div id="timestop-count"></div>
      </div>
    `;
    (document.getElementById('hud') || document.body).appendChild(root);

    this.root = root;
    this.flash = root.querySelector('#chant-flash');
    this.pips = root.querySelector('#chant-pips');
    this.pipsDots = root.querySelector('#chant-pips-dots');
    this.panel = root.querySelector('#chant-panel');
    this.spellName = root.querySelector('#chant-spell-name');
    this.progress = root.querySelector('#chant-progress');
    this.verse = root.querySelector('#chant-verse');
    this.reading = root.querySelector('#chant-reading');
    this.transcript = root.querySelector('#chant-transcript');
    this.hint = root.querySelector('#chant-hint');
    this.timestopBanner = root.querySelector('#timestop-banner');
    this.timestopCount = root.querySelector('#timestop-count');

    this._flashTimer = null;
    this.hidePanel();
    this.hideTimeStop();
    this.setCharge(0, 3);
  }

  setChargeHidden(hidden) {
    this.pips.style.display = hidden ? 'none' : '';
  }

  setCharge(current, max) {
    let dots = '';
    for (let i = 0; i < max; i++) {
      dots += `<span class="chant-pip${i < current ? ' filled' : ''}"></span>`;
    }
    this.pipsDots.innerHTML = dots;
    this.pips.classList.toggle('ready', current >= max);
  }

  // Charge full — invite the player to trigger the ultimate. Prompt depends on
  // the ultimate's kind (voice chant vs. pose).
  showReady(ult, voiceSupported) {
    this.panel.style.display = 'flex';
    this.panel.style.setProperty('--chant-color', ult.color || '#8fe3ff');
    this.panel.classList.add('ready');
    this.spellName.textContent = `必殺技 準備完了 — ${ult.name}`;
    this.progress.textContent = '';
    this.reading.textContent = '';
    this.transcript.textContent = '';
    if (ult.startPose === 'point') {
      this.verse.textContent = '👉 人差し指をカメラに向けて詠唱開始';
      this.hint.textContent = voiceSupported
        ? 'マイクに「スタープラチナ・ザ・ワールド」と唱えよ'
        : '⚠ 音声認識非対応 — スペースキーで詠唱';
    } else if (ult.startPose === 'summon') {
      this.verse.textContent = '✊ 両手をグーにして（上下）詠唱開始';
      this.hint.textContent = voiceSupported
        ? 'マイクに「布瑠部由良由良」と唱えよ'
        : '⚠ 音声認識非対応 — スペースキーで詠唱';
    } else {
      this.verse.textContent = '🙏 両手を合わせて（合掌）詠唱開始';
      this.hint.textContent = voiceSupported
        ? 'マイクに向かって呪文を唱えよ'
        : '⚠ 音声認識非対応 — スペースキーで詠唱';
    }
  }

  showVerse(spell, index, total, verse, voiceSupported) {
    this.panel.style.display = 'flex';
    this.panel.style.setProperty('--chant-color', spell.color);
    this.panel.classList.remove('ready');
    this.spellName.textContent = spell.name;
    this.progress.textContent = `詠唱 ${index + 1} / ${total}`;
    this.verse.textContent = verse.text;
    this.reading.textContent = verse.reading || '';
    this.transcript.textContent = '';
    this.hint.textContent = voiceSupported
      ? '🎤 唱えよ…（うまく進まなければ [スペース]）'
      : '[スペース] で次の節へ';
  }

  setTranscript(text) {
    this.transcript.textContent = text ? `🎤 ${text}` : '';
  }

  // Brief verse-accepted pulse.
  pulseVerse() {
    this.verse.classList.remove('chant-accept');
    // force reflow to restart the animation
    void this.verse.offsetWidth;
    this.verse.classList.add('chant-accept');
  }

  flashCast(spell) {
    this.hidePanel();
    this.flash.style.background =
      `radial-gradient(ellipse at center, ${spell.color}cc 0%, ${spell.color}33 40%, transparent 70%)`;
    this.flash.classList.add('show');
    // Big spell-name banner reusing the panel briefly.
    this.panel.style.display = 'flex';
    this.panel.classList.add('cast');
    this.panel.style.setProperty('--chant-color', spell.color);
    this.spellName.textContent = '';
    this.progress.textContent = '';
    this.verse.textContent = spell.name;
    this.reading.textContent = '';
    this.transcript.textContent = '';
    this.hint.textContent = '';
    if (this._flashTimer) clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      this.flash.classList.remove('show');
      this.panel.classList.remove('cast');
      this.hidePanel();
    }, 1400);
  }

  hidePanel() {
    this.panel.style.display = 'none';
    this.panel.classList.remove('ready');
  }

  // Time-stop banner + countdown + screen filter (driven from the game loop).
  setTimeStop(active, remainingSec) {
    this.timestopBanner.classList.toggle('show', active);
    document.body.classList.toggle('timestop', active);
    if (active) this.timestopCount.textContent = remainingSec > 0 ? `${remainingSec}` : '';
  }

  hideTimeStop() {
    this.timestopBanner.classList.remove('show');
    document.body.classList.remove('timestop');
  }

  // Fully hide everything (game over / title).
  hideAll() {
    this.hidePanel();
    this.hideTimeStop();
    this.flash.classList.remove('show');
    if (this._flashTimer) { clearTimeout(this._flashTimer); this._flashTimer = null; }
  }
}
