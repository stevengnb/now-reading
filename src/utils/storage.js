import AsyncStorage from "@react-native-async-storage/async-storage";

const DOCUMENTS_KEY = "documents";
const PROGRESS_KEY = "progress";
const STORAGE_VERSION_KEY = "storage_version";
const CURRENT_VERSION = 2;

function sentencesKey(id) {
  return `sentences_${id}`;
}

// --- Migration (v1 → v2: separate sentences from metadata) ---

let migratePromise = null;

function migrateIfNeeded() {
  if (!migratePromise) {
    migratePromise = performMigration().catch(() => {
      migratePromise = null; // Allow retry on next call
    });
  }
  return migratePromise;
}

async function performMigration() {
  const version = await AsyncStorage.getItem(STORAGE_VERSION_KEY);
  if (version && parseInt(version, 10) >= CURRENT_VERSION) return;

  const json = await AsyncStorage.getItem(DOCUMENTS_KEY);
  if (!json) {
    await AsyncStorage.setItem(STORAGE_VERSION_KEY, String(CURRENT_VERSION));
    return;
  }

  const docs = JSON.parse(json);
  if (!docs.length || !docs.some(d => d.sentences)) {
    // Already new format or empty
    await AsyncStorage.setItem(STORAGE_VERSION_KEY, String(CURRENT_VERSION));
    return;
  }

  // Old format detected — split sentences into separate keys
  const metadata = [];
  const pairs = [[STORAGE_VERSION_KEY, String(CURRENT_VERSION)]];

  for (const doc of docs) {
    const { sentences, ...meta } = doc;
    metadata.push({ ...meta, sentenceCount: sentences.length });
    pairs.push([sentencesKey(doc.id), JSON.stringify(sentences)]);
  }

  pairs.push([DOCUMENTS_KEY, JSON.stringify(metadata)]);
  await AsyncStorage.multiSet(pairs);
}

// --- Documents (metadata only) ---

export async function getDocuments() {
  await migrateIfNeeded();
  try {
    const json = await AsyncStorage.getItem(DOCUMENTS_KEY);
    return json ? JSON.parse(json) : [];
  } catch {
    return [];
  }
}

export async function getDocumentById(id) {
  try {
    const [docs, sentencesJson] = await Promise.all([
      getDocuments(),
      AsyncStorage.getItem(sentencesKey(id)),
    ]);
    const meta = docs.find((d) => d.id === id);
    if (!meta) return null;
    const sentences = sentencesJson ? JSON.parse(sentencesJson) : [];
    return { ...meta, sentences };
  } catch {
    return null;
  }
}


export async function saveDocument(name, sentences) {
  await migrateIfNeeded();
  const docs = await getDocuments();
  const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const meta = {
    id,
    name,
    uploadedAt: new Date().toISOString(),
    sentenceCount: sentences.length,
  };
  docs.unshift(meta);
  try {
    await AsyncStorage.multiSet([
      [DOCUMENTS_KEY, JSON.stringify(docs)],
      [sentencesKey(id), JSON.stringify(sentences)],
    ]);
  } catch {
    throw new Error("Failed to save document. Storage may be full.");
  }
  return { ...meta, sentences };
}

export async function deleteDocument(id) {
  const docs = await getDocuments();
  const filtered = docs.filter((d) => d.id !== id);
  const progress = await getAllProgress();
  delete progress[id];

  await Promise.all([
    AsyncStorage.setItem(DOCUMENTS_KEY, JSON.stringify(filtered)),
    AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)),
    AsyncStorage.removeItem(sentencesKey(id)),
  ]);
}

export async function reorderDocument(docId, direction) {
  const docs = await getDocuments();
  const idx = docs.findIndex((d) => d.id === docId);
  if (idx < 0) return docs;

  let newIdx;
  if (direction === "top") {
    newIdx = 0;
  } else if (direction === "up") {
    newIdx = Math.max(0, idx - 1);
  } else if (direction === "down") {
    newIdx = Math.min(docs.length - 1, idx + 1);
  } else {
    return docs;
  }

  if (newIdx === idx) return docs;

  const [removed] = docs.splice(idx, 1);
  docs.splice(newIdx, 0, removed);

  try {
    await AsyncStorage.setItem(DOCUMENTS_KEY, JSON.stringify(docs));
  } catch (err) {
    if (__DEV__) console.error("[storage] reorderDocument failed:", err);
  }
  return docs;
}

export async function updateDocumentMeta(docId, updates) {
  const docs = await getDocuments();
  const idx = docs.findIndex((d) => d.id === docId);
  if (idx < 0) return null;
  const safe = {};
  if (typeof updates.name === "string") safe.name = updates.name;
  if (typeof updates.finished === "boolean") safe.finished = updates.finished;
  docs[idx] = { ...docs[idx], ...safe };
  try {
    await AsyncStorage.setItem(DOCUMENTS_KEY, JSON.stringify(docs));
  } catch (err) {
    if (__DEV__) console.error("[storage] updateDocumentMeta failed:", err);
  }
  return docs[idx];
}

export async function getFirstSentence(docId) {
  try {
    const json = await AsyncStorage.getItem(sentencesKey(docId));
    if (!json) return "";
    const sentences = JSON.parse(json);
    return sentences[0] || "";
  } catch {
    return "";
  }
}

// --- Reading progress ---

export async function getAllProgress() {
  try {
    const json = await AsyncStorage.getItem(PROGRESS_KEY);
    return json ? JSON.parse(json) : {};
  } catch {
    return {};
  }
}

export async function getProgress(documentId) {
  const all = await getAllProgress();
  return all[documentId] ?? 0;
}

export async function saveProgress(documentId, currentIndex) {
  try {
    const all = await getAllProgress();
    all[documentId] = currentIndex;
    await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch (err) {
    if (__DEV__) console.error("[storage] saveProgress failed:", err);
  }
}

// --- Font size preference ---

const FONT_SIZE_KEY = "fontSize";

export async function getSavedFontSize() {
  try {
    const val = await AsyncStorage.getItem(FONT_SIZE_KEY);
    if (!val) return null;
    const parsed = parseInt(val, 10);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveFontSize(size) {
  try {
    await AsyncStorage.setItem(FONT_SIZE_KEY, String(size));
  } catch (err) {
    if (__DEV__) console.error("[storage] saveFontSize failed:", err);
  }
}
