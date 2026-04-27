// Heavy third-party libraries (mammoth, jszip/epub) are lazy-loaded inside their
// parse functions. Top-level imports crash Hermes because they access browser globals
// (DOMParser, XMLSerializer, etc.) at module init time.
//
// PDF: pdfjs-dist is incompatible with React Native Hermes (uses dynamic import()
// and browser APIs). PDF is not supported — users should open PDF, copy text, paste.

import { File as ExpoFile } from "expo-file-system";
import { splitIntoSentences } from "./splitter";
import { parseWebUrl } from "./webImport";

const MAX_SENTENCES = 100_000;

function checkSentenceLimit(sentences, label) {
  if (sentences.length > MAX_SENTENCES) {
    throw new Error(`${label} contains too many sentences (${sentences.length.toLocaleString()}). Maximum is ${MAX_SENTENCES.toLocaleString()}.`);
  }
  return sentences;
}

export async function parseDocx(uri) {
  // Lazy-load mammoth — its browser build accesses DOMParser.prototype at module init
  const mammoth = require("mammoth/mammoth.browser.min.js");
  const file = new ExpoFile(uri);
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const paragraphs = result.value.split(/\n+/);
  return checkSentenceLimit(splitIntoSentences(paragraphs), "Document");
}

export async function parseTxt(uri) {
  const file = new ExpoFile(uri);
  const text = await file.text();
  const paragraphs = text.split(/\n+/);
  return checkSentenceLimit(splitIntoSentences(paragraphs), "Document");
}

export async function parseEpub(uri) {
  // Lazy-load epub parser (which lazy-loads jszip internally)
  const { parseEpub: parseEpubFile } = require("./epubParser");
  return checkSentenceLimit(await parseEpubFile(uri), "Document");
}

export async function parseDocument(uri, name) {
  // Assumes normal file names from document picker (e.g. "file.docx"). Edge cases like
  // "file.docx.2024" are filtered upstream by MIME type in the picker.
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "docx") return parseDocx(uri);
  if (ext === "txt") return parseTxt(uri);
  if (ext === "epub") return parseEpub(uri);
  if (ext === "pdf") {
    throw new Error(
      "PDF is not supported yet. Please open the PDF, select all text, copy it, and use Paste Text instead."
    );
  }
  throw new Error(
    `Unsupported file type: .${ext}. Use DOCX, TXT, EPUB, or paste text directly.`
  );
}

export async function parseFromUrl(url) {
  return parseWebUrl(url);
}
