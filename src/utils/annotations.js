import AsyncStorage from "@react-native-async-storage/async-storage";

// Keys: annotations_{documentId}
// Structure: { bookmarks: [index, ...], highlights: [index, ...], notes: { [index]: "text" } }

function annotationsKey(documentId) {
  return `annotations_${documentId}`;
}

const EMPTY = { bookmarks: [], highlights: [], notes: {} };

export async function getAnnotations(documentId) {
  try {
    const json = await AsyncStorage.getItem(annotationsKey(documentId));
    if (!json) return { ...EMPTY };
    const parsed = JSON.parse(json);
    return {
      bookmarks: parsed.bookmarks ?? [],
      highlights: parsed.highlights ?? [],
      notes: parsed.notes ?? {},
    };
  } catch {
    return { ...EMPTY };
  }
}

async function saveAnnotations(documentId, annotations) {
  try {
    await AsyncStorage.setItem(annotationsKey(documentId), JSON.stringify(annotations));
  } catch (err) {
    if (__DEV__) console.error("[annotations] saveAnnotations failed:", err);
  }
}

export async function toggleBookmark(documentId, sentenceIndex) {
  const data = await getAnnotations(documentId);
  const idx = data.bookmarks.indexOf(sentenceIndex);
  if (idx >= 0) {
    data.bookmarks.splice(idx, 1);
  } else {
    data.bookmarks.push(sentenceIndex);
    data.bookmarks.sort((a, b) => a - b);
  }
  await saveAnnotations(documentId, data);
  return data;
}

export async function toggleHighlight(documentId, sentenceIndex) {
  const data = await getAnnotations(documentId);
  const idx = data.highlights.indexOf(sentenceIndex);
  if (idx >= 0) {
    data.highlights.splice(idx, 1);
  } else {
    data.highlights.push(sentenceIndex);
    data.highlights.sort((a, b) => a - b);
  }
  await saveAnnotations(documentId, data);
  return data;
}

export async function setNote(documentId, sentenceIndex, text) {
  const data = await getAnnotations(documentId);
  if (text && text.trim()) {
    data.notes[sentenceIndex] = text.trim();
  } else {
    delete data.notes[sentenceIndex];
  }
  await saveAnnotations(documentId, data);
  return data;
}

export async function deleteAnnotations(documentId) {
  try {
    await AsyncStorage.removeItem(annotationsKey(documentId));
  } catch (err) {
    if (__DEV__) console.error("[annotations] deleteAnnotations failed:", err);
  }
}
