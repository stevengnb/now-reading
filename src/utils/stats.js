import AsyncStorage from "@react-native-async-storage/async-storage";

const STATS_KEY = "reading_stats";

function todayKey() {
  return new Date().toISOString().slice(0, 10); // "2026-03-03"
}

const EMPTY_STATS = {
  totalSentencesRead: 0,
  completedDocuments: 0,
  dailyLog: {}, // { "2026-03-03": { sentences: 12, seconds: 600 } }
  currentStreak: 0,
  longestStreak: 0,
  lastReadDate: null,
};

function sanitizeStats(raw) {
  const dailyLog =
    raw.dailyLog && typeof raw.dailyLog === "object" && !Array.isArray(raw.dailyLog)
      ? raw.dailyLog
      : {};
  return {
    ...EMPTY_STATS,
    dailyLog,
    totalSentencesRead: Math.max(0, parseInt(raw.totalSentencesRead, 10) || 0),
    completedDocuments: Math.max(0, parseInt(raw.completedDocuments, 10) || 0),
    currentStreak: Math.max(0, Math.min(parseInt(raw.currentStreak, 10) || 0, 36500)),
    longestStreak: Math.max(0, Math.min(parseInt(raw.longestStreak, 10) || 0, 36500)),
    lastReadDate: typeof raw.lastReadDate === "string" ? raw.lastReadDate : null,
  };
}

export async function getStats() {
  try {
    const json = await AsyncStorage.getItem(STATS_KEY);
    if (!json) return { ...EMPTY_STATS, dailyLog: {} };
    return sanitizeStats(JSON.parse(json));
  } catch {
    return { ...EMPTY_STATS, dailyLog: {} };
  }
}

async function saveStats(stats) {
  try {
    await AsyncStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Silent failure
  }
}

export async function recordSentenceRead() {
  const stats = await getStats();
  const today = todayKey();

  stats.totalSentencesRead += 1;

  if (!stats.dailyLog[today]) {
    stats.dailyLog[today] = { sentences: 0, seconds: 0 };
  }
  stats.dailyLog[today].sentences += 1;

  // Update streak
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = yesterday.toISOString().slice(0, 10);

  if (stats.lastReadDate === today) {
    // Already reading today, no streak change
  } else if (stats.lastReadDate === yesterdayKey) {
    // Consecutive day — extend streak
    stats.currentStreak += 1;
  } else {
    // Streak broken — restart at 1
    stats.currentStreak = 1;
  }

  stats.lastReadDate = today;
  if (stats.currentStreak > stats.longestStreak) {
    stats.longestStreak = stats.currentStreak;
  }

  await saveStats(stats);
  return stats;
}

export async function recordSessionTime(seconds) {
  const stats = await getStats();
  const today = todayKey();
  if (!stats.dailyLog[today]) {
    stats.dailyLog[today] = { sentences: 0, seconds: 0 };
  }
  stats.dailyLog[today].seconds += seconds;
  await saveStats(stats);
  return stats;
}

export async function recordDocumentCompleted() {
  const stats = await getStats();
  stats.completedDocuments += 1;
  await saveStats(stats);
  return stats;
}

export function getTodaySentences(stats) {
  const today = todayKey();
  return stats.dailyLog[today]?.sentences ?? 0;
}

export function getTodaySeconds(stats) {
  const today = todayKey();
  return stats.dailyLog[today]?.seconds ?? 0;
}

export async function resetStats() {
  await saveStats({ ...EMPTY_STATS, dailyLog: {} });
}
