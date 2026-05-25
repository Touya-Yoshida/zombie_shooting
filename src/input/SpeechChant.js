// Thin wrapper around the Web Speech API (Chrome/Edge: webkitSpeechRecognition)
// used to listen to the player's chanting. It runs continuously with interim
// results and exposes the *current segment* transcript — `resetSegment()` marks
// the boundary when the player advances to the next verse so leftover speech
// from the previous verse doesn't bleed in.
//
// Recognition is unsupported on some browsers (and offline). Callers should
// check `supported`; UltimateSystem falls back to Space-key-only chanting.

export class SpeechChant {
  constructor() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.SR = SR || null;
    this.supported = !!SR;
    this.rec = null;
    this.active = false;
    this.onTranscript = null; // (text) => void
    this.onError = null;      // (errCode) => void
    this._base = 0;           // index into results[] where current segment starts
    this._len = 0;            // latest results length seen
  }

  start(lang = 'ja-JP') {
    if (!this.supported || this.active) return this.active;
    const rec = new this.SR();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (e) => {
      this._len = e.results.length;
      let txt = '';
      for (let i = this._base; i < e.results.length; i++) {
        txt += e.results[i][0]?.transcript || '';
      }
      this.onTranscript?.(txt.trim());
    };
    rec.onerror = (e) => {
      // 'no-speech' / 'aborted' are routine; surface others.
      if (e.error && e.error !== 'no-speech' && e.error !== 'aborted') {
        this.onError?.(e.error);
      }
    };
    rec.onend = () => {
      // Browser auto-stops periodically; restart while we still want to listen.
      if (this.active) {
        try { rec.start(); } catch { /* will retry on next onend */ }
      }
    };

    this.rec = rec;
    this.active = true;
    this._base = 0;
    this._len = 0;
    try { rec.start(); } catch { /* may already be starting */ }
    return true;
  }

  // Mark the boundary for a new verse: subsequent transcript ignores prior speech.
  resetSegment() {
    this._base = this._len;
  }

  stop() {
    this.active = false;
    if (this.rec) {
      try { this.rec.stop(); } catch {}
      this.rec.onend = null;
      this.rec.onresult = null;
      this.rec.onerror = null;
      this.rec = null;
    }
  }
}
