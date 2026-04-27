import { splitIntoSentences } from "../splitter";

describe("splitIntoSentences", () => {
  it("returns empty array for empty input", () => {
    expect(splitIntoSentences([])).toEqual([]);
  });

  it("returns empty array for whitespace-only paragraphs", () => {
    expect(splitIntoSentences(["   ", "\n", ""])).toEqual([]);
  });

  it("keeps a single sentence as-is", () => {
    expect(splitIntoSentences(["Hello world."])).toEqual(["Hello world."]);
  });

  it("splits on period + space + uppercase", () => {
    const result = splitIntoSentences([
      "First sentence. Second sentence. Third sentence.",
    ]);
    expect(result).toEqual([
      "First sentence.",
      "Second sentence.",
      "Third sentence.",
    ]);
  });

  it("splits on ! and ? boundaries", () => {
    const result = splitIntoSentences([
      "What happened? It was truly amazing! Then it all ended right there.",
    ]);
    expect(result).toEqual([
      "What happened?",
      "It was truly amazing!",
      "Then it all ended right there.",
    ]);
  });

  it("does NOT split when next char is lowercase", () => {
    const result = splitIntoSentences([
      "He said hello. and then left.",
    ]);
    // No uppercase after "hello. " so no split
    expect(result).toEqual(["He said hello. and then left."]);
  });

  it("splits before quoted text starting with double quote", () => {
    const result = splitIntoSentences([
      'He spoke. "Hello there," she said.',
    ]);
    expect(result).toEqual([
      "He spoke.",
      '"Hello there," she said.',
    ]);
  });

  // --- Abbreviation protection ---

  it("does NOT split on Indonesian Bible abbreviations", () => {
    const result = splitIntoSentences([
      "Lihat Kej. 18:22 untuk referensi. Abraham berdoa.",
    ]);
    expect(result).toEqual([
      "Lihat Kej. 18:22 untuk referensi.",
      "Abraham berdoa.",
    ]);
  });

  it("does NOT split on English Bible abbreviations", () => {
    const result = splitIntoSentences([
      "See Matt. 5:3 and Rom. 8:28 for details. Paul wrote this.",
    ]);
    expect(result).toEqual([
      "See Matt. 5:3 and Rom. 8:28 for details.",
      "Paul wrote this.",
    ]);
  });

  it("does NOT split on Indonesian general abbreviations", () => {
    const result = splitIntoSentences([
      "Buku dll. yang penting harus dibaca. Silakan mulai membaca sekarang.",
    ]);
    expect(result).toEqual([
      "Buku dll. yang penting harus dibaca.",
      "Silakan mulai membaca sekarang.",
    ]);
  });

  it("does NOT split on English general abbreviations", () => {
    const result = splitIntoSentences([
      "Mr. Smith went home. Dr. Jones stayed.",
    ]);
    expect(result).toEqual([
      "Mr. Smith went home.",
      "Dr. Jones stayed.",
    ]);
  });

  it("handles multiple abbreviations in one sentence", () => {
    const result = splitIntoSentences([
      "Lihat Kej. 1:1 dan Yoh. 3:16 serta Ptr. 2:7 untuk referensi.",
    ]);
    expect(result).toEqual([
      "Lihat Kej. 1:1 dan Yoh. 3:16 serta Ptr. 2:7 untuk referensi.",
    ]);
  });

  // --- Short chunk merging ---

  it("merges chunks shorter than 15 chars with previous sentence", () => {
    // "Mengapa?" is 8 chars, shorter than 15 — merges with previous
    // But only if there IS a previous sentence
    const result = splitIntoSentences([
      "Ini penting. Mengapa?",
    ]);
    // "Mengapa?" is 8 chars < 15, merges with "Ini penting."
    expect(result).toEqual(["Ini penting. Mengapa?"]);
  });

  it("does NOT merge first chunk even if short", () => {
    // A short first chunk has nothing to merge into, so it stands alone
    const result = splitIntoSentences(["Kunci Doa"]);
    expect(result).toEqual(["Kunci Doa"]);
  });

  it("keeps chunks of 15+ chars as separate sentences", () => {
    const result = splitIntoSentences([
      "Kalimat pertama yang panjang. Kalimat kedua juga panjang.",
    ]);
    expect(result).toEqual([
      "Kalimat pertama yang panjang.",
      "Kalimat kedua juga panjang.",
    ]);
  });

  // --- Multi-paragraph handling ---

  it("processes multiple paragraphs independently", () => {
    const result = splitIntoSentences([
      "Paragraph one sentence one. Paragraph one sentence two.",
      "Paragraph two sentence one.",
    ]);
    expect(result).toEqual([
      "Paragraph one sentence one.",
      "Paragraph one sentence two.",
      "Paragraph two sentence one.",
    ]);
  });

  it("skips empty paragraphs between content", () => {
    const result = splitIntoSentences([
      "First paragraph.",
      "",
      "   ",
      "Second paragraph.",
    ]);
    expect(result).toEqual(["First paragraph.", "Second paragraph."]);
  });

  // --- Real-world patterns from sample doc ---

  it("keeps Bible verse references as separate cards", () => {
    const result = splitIntoSentences([
      "Matius 7:8",
    ]);
    expect(result).toEqual(["Matius 7:8"]);
  });

  it("handles semicolons within a sentence (no split)", () => {
    const result = splitIntoSentences([
      "Mencari sesuatu perlu kesabaran, ketelitian dan ketekunan; demikian baru dapat menemukan.",
    ]);
    expect(result).toEqual([
      "Mencari sesuatu perlu kesabaran, ketelitian dan ketekunan; demikian baru dapat menemukan.",
    ]);
  });

  it("handles parenthetical references like (Kejadian 18:16-33)", () => {
    const result = splitIntoSentences([
      "(Kejadian 18:16-33)",
    ]);
    expect(result).toEqual(["(Kejadian 18:16-33)"]);
  });

  it("preserves inline Kej. references without splitting", () => {
    const input =
      'Abraham "masih tetap berdiri di hadapan TUHAN" (Kej. 18:22), dia berdoa syafaat bagi Sodom.';
    const result = splitIntoSentences([input]);
    expect(result).toEqual([input]);
  });

  // --- Edge cases ---

  it("handles sentence with no terminal punctuation", () => {
    const result = splitIntoSentences(["No period at the end"]);
    expect(result).toEqual(["No period at the end"]);
  });

  it("handles multiple spaces between sentences", () => {
    const result = splitIntoSentences([
      "First sentence.   Second sentence.",
    ]);
    expect(result).toEqual(["First sentence.", "Second sentence."]);
  });

  it("does not split on ellipsis-like patterns mid-sentence", () => {
    // period not followed by space+uppercase = no split
    const result = splitIntoSentences([
      "He said... and then left.",
    ]);
    expect(result).toEqual(["He said... and then left."]);
  });
});
