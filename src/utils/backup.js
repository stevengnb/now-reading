import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getDocuments } from "./storage";
import { getAnnotations } from "./annotations";
import { getStats } from "./stats";
import { getSettings } from "./settings";

// C-2: Only these settings keys are written back during restore
const ALLOWED_SETTINGS_KEYS = new Set([
  "theme", "fontFamily", "fontSize", "lineSpacingMultiplier",
  "hapticsEnabled", "autoAdvanceEnabled", "autoAdvanceSeconds", "keepScreenAwake",
  "ttsLanguage", "ttsRate", "ttsAutoRead",
  "dailyReminderEnabled", "dailyReminderHour", "dailyReminderMinute",
  "streakReminderEnabled", "streakReminderHour", "streakReminderMinute",
  "dailyGoalSentences", "onboardingComplete", "appLanguage",
]);

// H-4
const MAX_SENTENCES_PER_DOC = 100_000;

// C-2: doc.id must match the format produced by saveDocument()
const VALID_DOC_ID = /^doc_\d+_[a-z0-9]+$/;

function validateDocMeta(meta) {
  if (typeof meta.id !== "string" || !VALID_DOC_ID.test(meta.id)) {
    throw new Error(`Invalid document ID in backup: "${meta.id}". Backup may be corrupted.`);
  }
  if (typeof meta.name !== "string" || !meta.name.trim()) {
    throw new Error("Each document in the backup must have a non-empty name.");
  }
}

function sanitizeSettings(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const result = {};
  for (const key of ALLOWED_SETTINGS_KEYS) {
    if (key in raw) result[key] = raw[key];
  }
  return Object.keys(result).length > 0 ? result : null;
}

export async function exportLibrary() {
  const [documents, stats, settings] = await Promise.all([
    getDocuments(),
    getStats(),
    getSettings(),
  ]);

  // Hydrate each document with its sentences and annotations
  const fullDocs = await Promise.all(
    documents.map(async (doc) => {
      const [sentencesJson, annotations] = await Promise.all([
        AsyncStorage.getItem(`sentences_${doc.id}`),
        getAnnotations(doc.id),
      ]);
      return {
        ...doc,
        sentences: sentencesJson ? JSON.parse(sentencesJson) : [],
        annotations,
      };
    })
  );

  const progressJson = await AsyncStorage.getItem("progress");
  const progress = progressJson ? JSON.parse(progressJson) : {};

  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: fullDocs,
    progress,
    stats,
    settings,
  };

  const filePath = `${FileSystem.cacheDirectory}now-reading-backup.json`;
  await FileSystem.writeAsStringAsync(filePath, JSON.stringify(backup, null, 2));

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(filePath, {
      mimeType: "application/json",
      dialogTitle: "Export Reading Library",
      UTI: "public.json",
    });
  }

  return filePath;
}

export async function importLibrary(uri) {
  const content = await FileSystem.readAsStringAsync(uri);

  let backup;
  try {
    backup = JSON.parse(content);
  } catch {
    throw new Error("Backup file is not valid JSON.");
  }

  if (!backup || typeof backup !== "object" || backup.version !== 1 || !Array.isArray(backup.documents)) {
    throw new Error("Invalid backup file format.");
  }

  const pairs = [];

  // Rebuild documents metadata with full validation
  const metadata = backup.documents.map((doc) => {
    const { sentences, annotations, ...meta } = doc;

    // C-2 + M-3: validate required fields before using them as storage keys
    validateDocMeta(meta);

    if (!meta.sentenceCount && Array.isArray(sentences)) {
      meta.sentenceCount = sentences.length;
    }

    // H-4: validate sentences array before storing
    if (Array.isArray(sentences) && sentences.length > 0) {
      if (sentences.length > MAX_SENTENCES_PER_DOC) {
        throw new Error(`Document "${meta.name}" exceeds the maximum sentence count (${MAX_SENTENCES_PER_DOC.toLocaleString()}).`);
      }
      if (!sentences.every((s) => typeof s === "string")) {
        throw new Error(`Document "${meta.name}" contains invalid sentence data.`);
      }
      pairs.push([`sentences_${doc.id}`, JSON.stringify(sentences)]);
    }

    // Return only known-safe metadata fields
    return {
      id: meta.id,
      name: meta.name,
      uploadedAt: typeof meta.uploadedAt === "string" ? meta.uploadedAt : new Date().toISOString(),
      sentenceCount: typeof meta.sentenceCount === "number" && meta.sentenceCount >= 0 ? meta.sentenceCount : 0,
      ...(typeof meta.finished === "boolean" ? { finished: meta.finished } : {}),
    };
  });

  pairs.push(["documents", JSON.stringify(metadata)]);
  pairs.push(["storage_version", "2"]);

  if (backup.progress && typeof backup.progress === "object" && !Array.isArray(backup.progress)) {
    pairs.push(["progress", JSON.stringify(backup.progress)]);
  }
  if (backup.stats && typeof backup.stats === "object") {
    pairs.push(["reading_stats", JSON.stringify(backup.stats)]);
  }

  // C-2: only write back whitelisted settings keys
  const safeSettings = sanitizeSettings(backup.settings);
  if (safeSettings) {
    pairs.push(["app_settings", JSON.stringify(safeSettings)]);
  }

  // Collect annotation pairs before the single multiSet
  for (const doc of backup.documents) {
    if (doc.annotations && typeof doc.annotations === "object" && !Array.isArray(doc.annotations)) {
      pairs.push([`annotations_${doc.id}`, JSON.stringify(doc.annotations)]);
    }
  }

  await AsyncStorage.multiSet(pairs);

  return { documentCount: metadata.length };
}
