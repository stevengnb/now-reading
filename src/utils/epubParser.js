// JSZip lazy-loaded inside parseEpub() to avoid module-init issues in Hermes
import * as FileSystem from "expo-file-system";
import { splitIntoSentences } from "./splitter";

function stripHtmlTags(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

// H-5: escape attr before inserting into RegExp to prevent ReDoS
function getAttrValue(xml, attr) {
  const escaped = attr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}=["']([^"']+)["']`).exec(xml);
  return match ? match[1] : null;
}

// H-3: resolve href relative to opfDir and reject any path traversal
function safeContentPath(opfDir, href) {
  if (!href || typeof href !== "string") return null;
  // Collapse any ../ sequences
  const parts = (opfDir + href).split("/");
  const resolved = [];
  for (const part of parts) {
    if (part === "..") {
      if (resolved.length > 0) resolved.pop();
    } else if (part !== ".") {
      resolved.push(part);
    }
  }
  const fullPath = resolved.join("/");
  // Reject if the resolved path escapes the opfDir
  if (opfDir && !fullPath.startsWith(opfDir)) {
    return null;
  }
  return fullPath;
}

export async function parseEpub(uri) {
  const JSZip = require("jszip");

  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const zip = await JSZip.loadAsync(base64, { base64: true });

  // Parse container.xml to find OPF file path
  const containerFile = zip.file("META-INF/container.xml");
  if (!containerFile) {
    throw new Error("Invalid EPUB: missing META-INF/container.xml");
  }

  const containerXml = await containerFile.async("string");
  const rootfileMatch = /rootfile[^>]+full-path=["']([^"']+)["']/.exec(containerXml);
  if (!rootfileMatch) {
    throw new Error("Invalid EPUB: cannot find OPF path in container.xml");
  }

  // H-3: sanitize opfPath — must not traverse outside the zip root
  const opfPath = rootfileMatch[1].replace(/\.\.\//g, "").replace(/^\//, "");
  const opfDir = opfPath.includes("/")
    ? opfPath.substring(0, opfPath.lastIndexOf("/") + 1)
    : "";

  // Parse OPF to get manifest (id -> href) and spine order
  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error(`Invalid EPUB: OPF file not found at ${opfPath}`);
  }

  const opfXml = await opfFile.async("string");

  const manifest = {};
  const manifestItemRegex = /<item\s[^>]*>/g;
  let itemMatch;
  while ((itemMatch = manifestItemRegex.exec(opfXml)) !== null) {
    const item = itemMatch[0];
    const id = getAttrValue(item, "id");
    const href = getAttrValue(item, "href");
    if (id && href) manifest[id] = href;
  }

  const spineHrefs = [];
  const spineItemRegex = /<itemref\s[^>]+idref=["']([^"']+)["']/g;
  let spineMatch;
  while ((spineMatch = spineItemRegex.exec(opfXml)) !== null) {
    const idref = spineMatch[1];
    if (manifest[idref]) spineHrefs.push(manifest[idref]);
  }

  if (spineHrefs.length === 0) {
    throw new Error("Invalid EPUB: no spine items found");
  }

  // Extract text from each content document
  let allText = "";
  for (const href of spineHrefs) {
    // H-3: reject any href that traverses outside opfDir
    const fullPath = safeContentPath(opfDir, href);
    if (!fullPath) continue;

    const contentFile = zip.file(fullPath);
    if (!contentFile) continue;

    const html = await contentFile.async("string");
    const text = stripHtmlTags(html);
    allText += text + "\n\n";
  }

  const paragraphs = allText
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  return splitIntoSentences(paragraphs);
}
