const ABBREVIATIONS = [
  // Indonesian Bible books
  "Kej", "Kel", "Im", "Bil", "Ul", "Yos", "Hak", "Rut", "Sam", "Raj",
  "Taw", "Ezr", "Neh", "Est", "Ayb", "Mzm", "Ams", "Pkh", "Kid", "Yes",
  "Yer", "Rat", "Yeh", "Dan", "Hos", "Yl", "Am", "Ob", "Yun", "Mi",
  "Nah", "Hab", "Zef", "Hag", "Za", "Mal", "Mat", "Mrk", "Luk", "Yoh",
  "Kis", "Rm", "Kor", "Gal", "Ef", "Flp", "Kol", "Tes", "Tim", "Tit",
  "Ibr", "Yak", "Ptr", "Yud", "Why",
  // English Bible books
  "Gen", "Ex", "Exo", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth",
  "Kgs", "Chr", "Ezra", "Job", "Ps", "Psa", "Prov", "Eccl", "Song",
  "Isa", "Jer", "Lam", "Ezek", "Joel", "Amos", "Obad", "Jon",
  "Mic", "Zeph", "Zech", "Matt", "Mk", "Lk", "Jn",
  "Acts", "Rom", "Cor", "Eph", "Phil", "Col", "Thess", "Philem", "Heb",
  "Jas", "Pet", "Jude", "Rev",
  // Indonesian general
  "dll", "dst", "dsb", "dkk", "Yth", "hal", "hlm", "No", "Vol",
  "Dr", "Prof", "Sdr", "Sdri", "Bpk", "Ibu",
  // English general
  "vs", "cf", "ibid", "etc", "Mr", "Mrs", "Ms", "St",
];

// Sort longest first so longer abbreviations are replaced before substrings
ABBREVIATIONS.sort((a, b) => b.length - a.length);

// Unicode noncharacter — designated for internal use, will never appear in real text.
// Safer than \x01 which could theoretically exist in malformed DOCX extractions.
const ABBR_PLACEHOLDER = "\uFDD0";

function protectAbbreviations(text) {
  let result = text;
  for (const abbr of ABBREVIATIONS) {
    const regex = new RegExp(`\\b${abbr}\\.`, "g");
    result = result.replace(regex, `${abbr}${ABBR_PLACEHOLDER}`);
  }
  return result;
}

function restoreAbbreviations(text) {
  return text.replace(new RegExp(ABBR_PLACEHOLDER, "g"), ".");
}

function splitParagraph(paragraph) {
  const protected_ = protectAbbreviations(paragraph);

  // Find sentence boundaries: [.!?] followed by whitespace + uppercase/quote.
  // Uses exec() loop instead of lookbehind — compatible with iOS < 16.4.
  const re = /[.!?]\s+(?=[A-Z"])/g;
  const chunks = [];
  let lastEnd = 0;
  let m;
  while ((m = re.exec(protected_)) !== null) {
    chunks.push(protected_.slice(lastEnd, m.index + 1));
    lastEnd = m.index + m[0].length;
  }
  if (lastEnd < protected_.length) {
    chunks.push(protected_.slice(lastEnd));
  }
  if (chunks.length === 0) chunks.push(protected_);

  const sentences = [];
  for (const chunk of chunks) {
    const sentence = restoreAbbreviations(chunk).trim();
    if (!sentence) continue;
    if (sentence.length < 15 && sentences.length > 0) {
      sentences[sentences.length - 1] += " " + sentence;
    } else {
      sentences.push(sentence);
    }
  }
  return sentences;
}

export function splitIntoSentences(paragraphs) {
  const all = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    all.push(...splitParagraph(trimmed));
  }
  return all;
}
