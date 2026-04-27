// Storage tests — uses jest.isolateModules to reset the `migrated` flag between tests.

// Shared in-memory store for the AsyncStorage mock
// Must be prefixed with `mock` for jest.mock() scoping rules
let mockStore = {};

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key) => Promise.resolve(mockStore[key] ?? null)),
    setItem: jest.fn((key, val) => {
      mockStore[key] = val;
      return Promise.resolve();
    }),
    removeItem: jest.fn((key) => {
      delete mockStore[key];
      return Promise.resolve();
    }),
    multiSet: jest.fn((pairs) => {
      for (const [key, val] of pairs) {
        mockStore[key] = val;
      }
      return Promise.resolve();
    }),
  },
}));

// Helper: require storage inside isolateModules to reset `migrated` flag
function loadStorage() {
  let mod;
  jest.isolateModules(() => {
    mod = require("../storage");
  });
  return mod;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStore = {};
});

describe("storage", () => {
  describe("getDocuments", () => {
    it("returns empty array when no documents stored", async () => {
      const { getDocuments } = loadStorage();
      const docs = await getDocuments();
      expect(docs).toEqual([]);
    });

    it("returns stored documents", async () => {
      const mockDocs = [
        { id: "doc_1", name: "Test.docx", sentenceCount: 10 },
      ];
      mockStore["documents"] = JSON.stringify(mockDocs);
      mockStore["storage_version"] = "2";

      const { getDocuments } = loadStorage();
      const docs = await getDocuments();
      expect(docs).toEqual(mockDocs);
    });
  });

  describe("saveDocument", () => {
    it("saves document metadata and sentences separately", async () => {
      const { saveDocument, getDocuments } = loadStorage();
      const sentences = ["Sentence one.", "Sentence two."];
      const result = await saveDocument("Test.docx", sentences);

      expect(result.name).toBe("Test.docx");
      expect(result.sentenceCount).toBe(2);
      expect(result.sentences).toEqual(sentences);
      expect(result.id).toMatch(/^doc_/);
      expect(result.uploadedAt).toBeDefined();

      // Verify metadata stored without sentences array
      const docs = await getDocuments();
      expect(docs).toHaveLength(1);
      expect(docs[0].sentences).toBeUndefined();
      expect(docs[0].sentenceCount).toBe(2);

      // Verify sentences stored separately
      const sentencesJson = mockStore[`sentences_${result.id}`];
      expect(JSON.parse(sentencesJson)).toEqual(sentences);
    });

    it("prepends new documents (most recent first)", async () => {
      const { saveDocument, getDocuments } = loadStorage();
      await saveDocument("First.docx", ["A."]);
      await saveDocument("Second.docx", ["B."]);

      const docs = await getDocuments();
      expect(docs[0].name).toBe("Second.docx");
      expect(docs[1].name).toBe("First.docx");
    });
  });

  describe("getDocumentById", () => {
    it("returns document with sentences hydrated", async () => {
      const { saveDocument, getDocumentById } = loadStorage();
      const saved = await saveDocument("Test.docx", ["Hello.", "World."]);

      const doc = await getDocumentById(saved.id);
      expect(doc.name).toBe("Test.docx");
      expect(doc.sentences).toEqual(["Hello.", "World."]);
    });

    it("returns null for non-existent id", async () => {
      const { getDocumentById } = loadStorage();
      const doc = await getDocumentById("doc_nonexistent");
      expect(doc).toBeNull();
    });
  });

  describe("deleteDocument", () => {
    it("removes document, sentences, and progress", async () => {
      const { saveDocument, deleteDocument, getDocuments, getProgress } =
        loadStorage();
      const saved = await saveDocument("Test.docx", ["A.", "B."]);
      // Simulate some progress
      mockStore["progress"] = JSON.stringify({ [saved.id]: 1 });

      await deleteDocument(saved.id);

      const docs = await getDocuments();
      expect(docs).toHaveLength(0);

      expect(mockStore[`sentences_${saved.id}`]).toBeUndefined();

      const progress = await getProgress(saved.id);
      expect(progress).toBe(0);
    });
  });

  describe("progress", () => {
    it("returns 0 for unknown document", async () => {
      const { getProgress } = loadStorage();
      const progress = await getProgress("doc_unknown");
      expect(progress).toBe(0);
    });

    it("saves and retrieves progress", async () => {
      const { saveProgress, getProgress } = loadStorage();
      await saveProgress("doc_1", 42);
      const progress = await getProgress("doc_1");
      expect(progress).toBe(42);
    });

    it("getAllProgress returns full map", async () => {
      const { saveProgress, getAllProgress } = loadStorage();
      await saveProgress("doc_1", 10);
      await saveProgress("doc_2", 20);

      const all = await getAllProgress();
      expect(all).toEqual({ doc_1: 10, doc_2: 20 });
    });

    it("overwrites previous progress", async () => {
      const { saveProgress, getProgress } = loadStorage();
      await saveProgress("doc_1", 5);
      await saveProgress("doc_1", 15);
      expect(await getProgress("doc_1")).toBe(15);
    });
  });

  describe("font size", () => {
    it("returns null when no font size saved", async () => {
      const { getSavedFontSize } = loadStorage();
      const size = await getSavedFontSize();
      expect(size).toBeNull();
    });

    it("saves and retrieves font size", async () => {
      const { saveFontSize, getSavedFontSize } = loadStorage();
      await saveFontSize(28);
      const size = await getSavedFontSize();
      expect(size).toBe(28);
    });

    it("returns null when stored value is non-numeric (NaN guard)", async () => {
      mockStore["fontSize"] = "abc";
      const { getSavedFontSize } = loadStorage();
      const size = await getSavedFontSize();
      expect(size).toBeNull();
    });
  });

  describe("v1 → v2 migration", () => {
    it("migrates old format (sentences in metadata) to new format", async () => {
      // Set up v1 data: documents array with embedded sentences
      const v1Docs = [
        {
          id: "doc_old",
          name: "Old.docx",
          uploadedAt: "2025-01-01T00:00:00.000Z",
          sentences: ["Sentence A.", "Sentence B.", "Sentence C."],
        },
      ];
      mockStore["documents"] = JSON.stringify(v1Docs);
      // No storage_version key = v1

      const { getDocuments, getDocumentById } = loadStorage();

      // getDocuments triggers migration
      const docs = await getDocuments();
      expect(docs).toHaveLength(1);
      expect(docs[0].sentenceCount).toBe(3);
      expect(docs[0].sentences).toBeUndefined();

      // Sentences should be accessible via getDocumentById
      const doc = await getDocumentById("doc_old");
      expect(doc.sentences).toEqual([
        "Sentence A.",
        "Sentence B.",
        "Sentence C.",
      ]);

      // Version should be set to 2
      expect(mockStore["storage_version"]).toBe("2");
    });

    it("skips migration when already on v2", async () => {
      const AsyncStorage =
        require("@react-native-async-storage/async-storage").default;

      mockStore["storage_version"] = "2";
      const docs = [
        { id: "doc_1", name: "New.docx", sentenceCount: 5 },
      ];
      mockStore["documents"] = JSON.stringify(docs);
      mockStore["sentences_doc_1"] = JSON.stringify(["A.", "B.", "C.", "D.", "E."]);

      const { getDocuments } = loadStorage();
      const result = await getDocuments();
      expect(result).toEqual(docs);
      // multiSet should not have been called (no migration)
      expect(AsyncStorage.multiSet).not.toHaveBeenCalled();
    });
  });
});
