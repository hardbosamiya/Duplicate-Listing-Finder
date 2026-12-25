/** Text normalisation shared by the matcher, the tests and the Match Inspector. */

/** Seller noise that never identifies a product. */
const MARKETING: RegExp[] = [
  /\b100\s*%\s*(genuine|original|authentic)\b/g,
  /\bbill\s*(\+|and|&)\s*warranty\b/g,
  /\b(with\s+)?\d+\s+years?\s+warranty\b/g,
  /\blatest\s+(20\d\d\s+)?model\b/g,
  /\basli\s+product\b/g,
  /\bsealed(\s+pack)?\b/g,
  /\bbest\s+(price|deal|offer)\b/g,
  /\b(fast|free|express)\s+(delivery|shipping)\b/g,
  /\b(brand\s+new|limited\s+offer|original)\b/g,
];

const UNITS: [RegExp, string][] = [
  [/(\d)\s*(?:gigabytes?|gb)\b/g, "$1gb "],
  [/(\d)\s*(?:terabytes?|tb)\b/g, "$1tb "],
  [/(\d)\s*mah\b/g, "$1mah "],
  [/(\d)\s*(?:watts?|w)\b/g, "$1w "],
  [/(\d)\s*(?:millilit(?:er|re)s?|ml)\b/g, "$1ml "],
  [/(\d)\s*(?:lit(?:er|re)s?|ltrs?|l)\b/g, "$1l "],
  [/(\d)\s*(?:millimet(?:er|re)s?|mm)\b/g, "$1mm "],
  [/(\d)\s*(?:inch(?:es)?\b|")/g, "$1in "],
];

/** Lowercase, unify Unicode and units, drop marketing phrases and punctuation. */
export function cleanText(raw: string): string {
  let t = raw.normalize("NFKC").toLowerCase().replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019']/g, "");
  t = t.replace(/(\d),(\d{3})(?!\d)/g, "$1$2");
  for (const re of MARKETING) t = t.replace(re, " ");
  for (const [re, to] of UNITS) t = t.replace(re, to);
  // Keep the dot in 1.2l, turn every other symbol into a space.
  t = t.replace(/(\d)\.(\d)/g, "$1\u0001$2").replace(/[^\p{L}\p{N}\u0001]+/gu, " ").replace(/\u0001/g, ".");
  return t.replace(/\s+/g, " ").trim();
}

export function tokenize(text: string): string[] {
  return text ? text.split(" ").filter(Boolean) : [];
}

/** Trigrams inside each padded word, so word order does not matter but spelling does. */
export function charNgrams(text: string, n = 3): string[] {
  const grams: string[] = [];
  for (const word of tokenize(text)) {
    const padded = ` ${word} `;
    if (padded.length <= n) grams.push(padded);
    else for (let i = 0; i + n <= padded.length; i++) grams.push(padded.slice(i, i + n));
  }
  return grams;
}

/** Edit distance counting insert, delete, substitute and adjacent swap as one step each. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const d = Array.from({ length: a.length + 1 }, (_, i) => {
    const row = new Array<number>(b.length + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/** One typo is tolerated in purely alphabetic words of minLength+. Never in tokens with digits. */
export function isTypoOf(a: string, b: string, minLength = 5): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < minLength || Math.abs(a.length - b.length) > 1) return false;
  if (a[0] !== b[0] || !/^\p{L}+$/u.test(a) || !/^\p{L}+$/u.test(b)) return false;
  return editDistance(a, b) <= 1;
}

/** Map minor spelling variants of the brand column onto the more common spelling. */
export function buildBrandMap(brands: string[]): Map<string, string> {
  const counts = new Map<string, number>();
  for (const b of brands) {
    const key = cleanText(b);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ordered = [...counts].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  const canonical: [string, number][] = [];
  const map = new Map<string, string>();
  for (const [name, count] of ordered) {
    // Requires a clear majority, so two real brands one letter apart stay apart.
    const target = canonical.find(([c, n]) => n >= count * 3 && isTypoOf(c, name, 4));
    map.set(name, target ? target[0] : name);
    if (!target) canonical.push([name, count]);
  }
  return map;
}
