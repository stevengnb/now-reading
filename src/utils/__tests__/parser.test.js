import { parseDocument, parseFromUrl } from "../parser";

// Mock expo-file-system
jest.mock("expo-file-system", () => ({
  File: jest.fn(),
  readAsStringAsync: jest.fn(),
  EncodingType: { Base64: "base64" },
}));

// Mock mammoth
jest.mock("mammoth/mammoth.browser.min.js", () => ({
  extractRawText: jest.fn(),
}));


// Mock epubParser
jest.mock("../epubParser", () => ({
  parseEpub: jest.fn(),
}));

// Mock webImport
jest.mock("../webImport", () => ({
  parseWebUrl: jest.fn(),
}));

// Mock splitter — parser's job is dispatch + paragraph extraction, not splitting
jest.mock("../splitter", () => ({
  splitIntoSentences: jest.fn((paragraphs) =>
    paragraphs.filter((p) => p.trim())
  ),
}));

const { File: ExpoFile, readAsStringAsync } = require("expo-file-system");
const mammoth = require("mammoth/mammoth.browser.min.js");
const { parseEpub } = require("../epubParser");
const { parseWebUrl } = require("../webImport");
const { splitIntoSentences } = require("../splitter");

describe("parseDocument", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("dispatch by extension", () => {
    it("routes .docx files to mammoth parser", async () => {
      const mockArrayBuffer = new ArrayBuffer(8);
      ExpoFile.mockImplementation(() => ({
        arrayBuffer: () => Promise.resolve(mockArrayBuffer),
      }));
      mammoth.extractRawText.mockResolvedValue({ value: "Hello world" });
      splitIntoSentences.mockReturnValue(["Hello world"]);

      const result = await parseDocument("/path/to/file.docx", "file.docx");

      expect(ExpoFile).toHaveBeenCalledWith("/path/to/file.docx");
      expect(mammoth.extractRawText).toHaveBeenCalledWith({
        arrayBuffer: mockArrayBuffer,
      });
      expect(result).toEqual(["Hello world"]);
    });

    it("routes .DOCX files (case-insensitive)", async () => {
      ExpoFile.mockImplementation(() => ({
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      }));
      mammoth.extractRawText.mockResolvedValue({ value: "Test" });
      splitIntoSentences.mockReturnValue(["Test"]);

      await parseDocument("/path/to/file.DOCX", "file.DOCX");
      expect(mammoth.extractRawText).toHaveBeenCalled();
    });

    it("routes .txt files to text parser", async () => {
      ExpoFile.mockImplementation(() => ({
        text: () => Promise.resolve("Line one\n\nLine two"),
      }));
      splitIntoSentences.mockReturnValue(["Line one", "Line two"]);

      const result = await parseDocument("/path/to/file.txt", "notes.txt");

      expect(ExpoFile).toHaveBeenCalledWith("/path/to/file.txt");
      expect(splitIntoSentences).toHaveBeenCalledWith([
        "Line one",
        "Line two",
      ]);
      expect(result).toEqual(["Line one", "Line two"]);
    });

    it("throws clear error for .pdf files (not supported in RN)", async () => {
      await expect(
        parseDocument("/path/to/file.pdf", "file.pdf")
      ).rejects.toThrow("PDF is not supported yet");
    });

    it("routes .epub files to EPUB parser", async () => {
      parseEpub.mockResolvedValue(["EPUB sentence"]);

      const result = await parseDocument("/path/to/book.epub", "book.epub");
      expect(parseEpub).toHaveBeenCalledWith("/path/to/book.epub");
      expect(result).toEqual(["EPUB sentence"]);
    });

    it("throws for unsupported file types", async () => {
      await expect(
        parseDocument("/path/to/file.xyz", "file.xyz")
      ).rejects.toThrow("Unsupported file type: .xyz");
    });

    it("throws for files with no extension", async () => {
      await expect(
        parseDocument("/path/to/readme", "readme")
      ).rejects.toThrow("Unsupported file type");
    });
  });

  describe("txt parsing", () => {
    it("splits text on newlines to create paragraphs", async () => {
      ExpoFile.mockImplementation(() => ({
        text: () =>
          Promise.resolve("Para one.\n\nPara two.\n\n\nPara three."),
      }));
      splitIntoSentences.mockImplementation((paras) =>
        paras.filter((p) => p.trim())
      );

      await parseDocument("/path/to/file.txt", "file.txt");

      expect(splitIntoSentences).toHaveBeenCalledWith([
        "Para one.",
        "Para two.",
        "Para three.",
      ]);
    });
  });

  describe("docx parsing", () => {
    it("splits mammoth output on newlines to create paragraphs", async () => {
      ExpoFile.mockImplementation(() => ({
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      }));
      mammoth.extractRawText.mockResolvedValue({
        value: "Para one.\n\nPara two.",
      });
      splitIntoSentences.mockImplementation((paras) =>
        paras.filter((p) => p.trim())
      );

      await parseDocument("/path/to/file.docx", "file.docx");

      expect(splitIntoSentences).toHaveBeenCalledWith([
        "Para one.",
        "Para two.",
      ]);
    });
  });

  describe("parseFromUrl", () => {
    it("delegates to parseWebUrl", async () => {
      parseWebUrl.mockResolvedValue(["Web sentence"]);

      const result = await parseFromUrl("https://example.com");
      expect(parseWebUrl).toHaveBeenCalledWith("https://example.com");
      expect(result).toEqual(["Web sentence"]);
    });
  });
});
