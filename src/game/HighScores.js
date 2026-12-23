// 得点の付け方が変わったので新しい鍵に保存する。以前の記録(flame_alchemist_scores_v1)は消さずに残す
const STORAGE_KEY = 'shikabane_scores_v3';
const MAX_PER_MODE = 10;

function loadAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { timed: [], endless: [] };
    const parsed = JSON.parse(raw);
    return {
      timed: Array.isArray(parsed.timed) ? parsed.timed : [],
      endless: Array.isArray(parsed.endless) ? parsed.endless : []
    };
  } catch {
    return { timed: [], endless: [] };
  }
}

function saveAll(all) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

export function getScores(mode) {
  const all = loadAll();
  return all[mode] || [];
}

export function submitScore(entry) {
  const mode = entry.mode === 'endless' ? 'endless' : 'timed';
  const all = loadAll();
  const list = all[mode] || [];
  const score = entry.score;
  const record = {
    score,
    kills: entry.kills,
    survivedMs: entry.survivedMs,
    mode,
    chars: entry.chars,
    rank: entry.rank,
    cleared: !!entry.clear,
    date: Date.now()
  };
  list.push(record);
  list.sort((a, b) => b.score - a.score || b.kills - a.kills);
  const trimmed = list.slice(0, MAX_PER_MODE);
  all[mode] = trimmed;
  saveAll(all);
  const rank = trimmed.findIndex((r) => r === record);
  return {
    record,
    rank: rank === -1 ? null : rank + 1,
    isNewBest: rank === 0,
    inTop: rank !== -1
  };
}

export function clearScores() {
  saveAll({ timed: [], endless: [] });
}

