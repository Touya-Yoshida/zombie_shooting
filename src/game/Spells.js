// Per-character ultimate definitions. Each character's ultimate has a `kind`
// that decides how it is triggered and what it does:
//
//   'chant'    — voice-chanted incantation (verse by verse) → forward-cone AoE.
//                Only the mage (pink_alchemist) uses this. Spell: 黒棺.
//   'timestop' — pose-triggered (point index finger) → freezes every enemy for
//                a few seconds and makes the player invulnerable. The 幽波紋使い
//                (Stand user): スタープラチナ・ザ・ワールド.
//   'none'     — no ultimate yet (room for future Domain-Expansion-style moves).
//
// The chant *system* (SpeechChant / ChantOverlay) is shared; only this data and
// the UltimateSystem's per-kind branch differ.

export const ULTIMATES = {
  // 魔法使い — 漆黒の檻で標的を封じ砕く禁断の鬼道（前方範囲AoE）
  pink_alchemist: {
    kind: 'chant',
    name: '破道の九十・黒棺',
    color: '#b06bff',
    effect: 'coffin',
    damage: 600,
    range: 36,
    halfAngle: Math.PI * 0.5,
    // オリジナルの詠唱（原作の再現ではなく独自創作・闇/棺モチーフ）。
    verses: [
      { text: '滲み出す混濁の紋章 不遜なる狂気の器',
        reading: 'にじみだすこんだくのもんしょう ふそんなるきょうきのうつわ' },
      { text: '湧き上がり・否定し・痺れ・瞬き・眠りを妨げる',
        reading: 'わきあがり ひていし しびれ まばたき ねむりをさまたげる' },
      { text: '爬行する鉄の王女 絶えず自壊する泥の人形',
        reading: 'はこうするてつのおうじょ たえずじかいするどろのにんぎょう' },
              { text: '結合せよ 反発せよ 地に満ち己の無力を知れ',
        reading: 'けつごうせよ はんぱつせよ ちにみちおれのむりょくをしれ' },
      { text: '破道の九十・黒棺',
        reading: 'はどうのきゅうじゅう くろひつぎ' }
    ]
  },

  // 幽波紋使い — 人差し指をカメラに向けて詠唱 → 時を止める
  martial_artist: {
    kind: 'chant',
    name: 'スタープラチナ・ザ・ワールド',
    color: '#66e0c0',
    effect: 'timestop',
    startPose: 'point',   // 人差し指をカメラに向けて詠唱開始
    durationMs: 9000,
    verses: [
      { text: 'スタープラチナ・ザ・ワールド', reading: 'すたーぷらちなざわーるど' }
    ]
  },

  // 式神使い — 「布瑠部由良由良」で魔虚羅を召喚（20秒オート殲滅）
  shadow_user: {
    kind: 'chant',
    name: '魔虚羅 — 布瑠部由良由良',
    color: '#c0b0ff',
    effect: 'mahoraga',
    startPose: 'summon',   // 両手グー（上下）で詠唱開始
    durationMs: 20000,
    verses: [
      { text: '布瑠部由良由良', reading: 'ふるべゆらゆら' }
    ]
  },

  // 未実装（将来：領域展開など）
  flame_colonel: { kind: 'none' },
  sword_kirito: { kind: 'none' }
};

export function getUltimate(characterId) {
  return ULTIMATES[characterId] || { kind: 'none' };
}

// --- Lenient voice matching (chant kind only) -----------------------------
// Archaic / coined spell words are essentially impossible for browser speech
// recognition to transcribe accurately, so we judge a verse "chanted" with a
// deliberately forgiving heuristic: rough bigram similarity to the text OR its
// reading, OR simply a spoken phrase of comparable length. Space-key covers the
// rest.

export function normalizeJa(s) {
  return (s || '')
    .replace(/[\s　ー、。・，．！？!?「」『』（）()\-—–~〜【】…]/g, '')
    .toLowerCase();
}

function bigrams(s) {
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

function diceCoefficient(a, b) {
  a = normalizeJa(a);
  b = normalizeJa(b);
  if (!a.length || !b.length) return 0;
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  const counts = new Map();
  for (const g of ba) counts.set(g, (counts.get(g) || 0) + 1);
  let inter = 0;
  for (const g of bb) {
    const c = counts.get(g) || 0;
    if (c > 0) { inter++; counts.set(g, c - 1); }
  }
  return (2 * inter) / (ba.length + bb.length);
}

// Similarity needed to accept a verse. Raise for stricter judging, lower if the
// archaic wording makes it too hard. (Previously a "spoke roughly the right
// length" path let almost any utterance through — that's removed; content must
// actually resemble the verse now. The Space-key fallback still covers misses.)
export const CHANT_SIM_THRESHOLD = 0.3;

export function chantMatch(transcript, verse) {
  const t = normalizeJa(transcript);
  if (t.length < 3) return { ok: false, sim: 0, len: t.length };
  const sim = Math.max(
    diceCoefficient(t, verse.text),
    diceCoefficient(t, verse.reading || '')
  );
  return { ok: sim >= CHANT_SIM_THRESHOLD, sim, len: t.length };
}
