import { splitIntoSentences } from "./splitter";

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB
const FETCH_TIMEOUT_MS = 15_000;

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fd[0-9a-f]{2}:/i,   // IPv6 ULA fd00::/8
  /^fc[0-9a-f]{2}:/i,   // IPv6 ULA fc00::/8 (previously missing)
  /^169\.254\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,  // 100.64.0.0/10 shared space
  /^198\.1[89]\./,       // 198.18.0.0/15 benchmarking
  /^::ffff:/i,           // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  /^fe[89ab]/i,          // IPv6 link-local fe80::/10 (fe80:: – febf::)
];

function validateUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL. Please enter a valid web address.");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, ""); // strip IPv6 brackets
  for (const pattern of PRIVATE_HOST_PATTERNS) {
    if (pattern.test(hostname)) {
      throw new Error("Importing from local or private network addresses is not allowed.");
    }
  }
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export async function parseWebUrl(url) {
  validateUrl(url);

  // M-6: timeout to prevent indefinite UI hang
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url, { signal: controller.signal });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out. The page took too long to respond.");
    }
    // L-4: generic message — don't leak internal fetch error detail
    throw new Error("Could not reach this URL. Check your connection or try a different address.");
  } finally {
    clearTimeout(timeoutId);
  }

  // C-1: re-validate the final URL after any redirects (SSRF via redirect chain)
  if (response.url && response.url !== url) {
    try {
      validateUrl(response.url);
    } catch {
      throw new Error("URL redirected to a blocked destination.");
    }
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch URL: HTTP ${response.status}.`);
  }

  // M-2: only process HTML and plain text
  const ct = response.headers.get("content-type") ?? "";
  if (!ct.includes("text/html") && !ct.includes("text/plain")) {
    const displayType = ct.split(";")[0].trim() || "unknown";
    throw new Error(`This URL does not point to a readable page (type: ${displayType}).`);
  }

  // H-1: reject oversized responses before buffering
  const contentLength = parseInt(response.headers.get("content-length") || "0", 10);
  if (contentLength > MAX_RESPONSE_BYTES) {
    throw new Error("Page is too large to import (max 5 MB).");
  }

  let html = await response.text();
  if (html.length > MAX_RESPONSE_BYTES) {
    throw new Error("Page content exceeds size limit (max 5 MB).");
  }

  // Strip script and style tags and their contents
  html = html.replace(/<script\b[\s\S]*?<\/script>/gi, " ");
  html = html.replace(/<style\b[\s\S]*?<\/style>/gi, " ");

  // Strip remaining HTML tags
  html = html.replace(/<[^>]+>/g, " ");

  // Decode common HTML entities
  html = decodeHtmlEntities(html);

  // Normalize whitespace — collapse spaces/tabs but preserve paragraph breaks
  html = html.replace(/[ \t]+/g, " ");
  html = html.replace(/\n[ \t]*/g, "\n");
  html = html.replace(/\n{3,}/g, "\n\n");

  const paragraphs = html
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  return splitIntoSentences(paragraphs);
}
