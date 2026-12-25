import { CONFIG } from "./config";
import { ATTRIBUTE_LABELS, VARIANT_KEYS, VARIANT_WORDS } from "./attributes";
import { charNgrams, editDistance, isTypoOf, tokenize } from "./preprocessing";
import { cosine, TfidfVectorizer, type SparseVector } from "./tfidf";
import type { AttributeKey, Decision, PairResult, PreparedListing } from "./types";

/** Order-free fuzzy score: greedily pair tokens by edit similarity. Tokens with digits must be equal. */
export function fuzzySimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const remaining = [...b];
  const unmatched: string[] = [];
  let total = 0;
  for (const token of a) {
    const i = remaining.indexOf(token);
    if (i >= 0) {
      total += 1;
      remaining.splice(i, 1);
    } else unmatched.push(token);
  }
  for (const token of unmatched) {
    if (/\d/.test(token)) continue;
    let best = 0;
    let at = -1;
    remaining.forEach((other, i) => {
      if (/\d/.test(other)) return;
      const s = 1 - editDistance(token, other) / Math.max(token.length, other.length);
      if (s > best) [best, at] = [s, i];
    });
    if (best >= 0.7) {
      total += best;
      remaining.splice(at, 1);
    }
  }
  return (2 * total) / (a.length + b.length);
}

export interface ModelComparison {
  score: number;
  status: "same" | "uncertain" | "conflict";
  note: string;
}

export function compareModels(a: string[], b: string[]): ModelComparison {
  const nameA = a.join(" ") || "none";
  const nameB = b.join(" ") || "none";
  if (a.length === 0 && b.length === 0) return { score: 0.5, status: "uncertain", note: "neither title names a model" };
  if (a.join("") === b.join("")) return { score: 1, status: "same", note: nameA };

  const restB = [...b];
  let typos = 0;
  const restA = a.filter((token) => {
    let i = restB.indexOf(token);
    if (i < 0) {
      i = restB.findIndex((other) => isTypoOf(token, other));
      if (i >= 0) typos++;
    }
    if (i >= 0) restB.splice(i, 1);
    return i < 0;
  });
  const pair = `${nameA} vs ${nameB}`;
  if (restA.length === 0 && restB.length === 0) return { score: typos ? 0.9 : 1, status: "same", note: nameA };
  if ([...restA, ...restB].some((t) => VARIANT_WORDS.has(t))) return { score: 0, status: "conflict", note: pair };
  if (restA.length > 0 && restB.length > 0) return { score: 0, status: "conflict", note: pair };
  // One title has an extra word we cannot classify, e.g. "steel": suspicious, not proof.
  return { score: 0.5, status: "uncertain", note: pair };
}

export interface AttributeComparison {
  score: number;
  matching: string[];
  conflicts: string[];
  missing: string[];
  missingVariant: boolean;
}

const KEYS = Object.keys(ATTRIBUTE_LABELS) as AttributeKey[];

/**
 * `expected` holds specs that most listings of this model state. If both sellers omit one, the pair
 * is unproven rather than equal.
 */
export function compareAttributes(
  a: PreparedListing, b: PreparedListing, expected: ReadonlySet<AttributeKey> = new Set(),
): AttributeComparison {
  const out: AttributeComparison = { score: 1, matching: [], conflicts: [], missing: [], missingVariant: false };
  for (const key of KEYS) {
    const x = a.attributes[key];
    const y = b.attributes[key];
    if (!x && !y) {
      if (expected.has(key)) {
        out.missing.push(`${ATTRIBUTE_LABELS[key]}: not stated by either seller`);
        out.missingVariant = true;
      }
      continue;
    }
    if (x && y) {
      if (x === y) out.matching.push(`${ATTRIBUTE_LABELS[key]}: ${x}`);
      else out.conflicts.push(`${ATTRIBUTE_LABELS[key]}: ${x} vs ${y}`);
    } else {
      out.missing.push(`${ATTRIBUTE_LABELS[key]}: ${x ?? y} stated by only one seller`);
      if (VARIANT_KEYS.has(key)) out.missingVariant = true;
    }
  }
  const seen = out.matching.length + out.conflicts.length + out.missing.length;
  out.score = seen ? out.matching.length / seen : 0.5;
  return out;
}

/** Cheap check used to skip text scoring for pairs that can never merge. */
export function sameBlock(a: PreparedListing, b: PreparedListing): boolean {
  if (a.brandKey !== b.brandKey) return false;
  const ta = a.attributes.productType;
  const tb = b.attributes.productType;
  return ta && tb ? ta === tb : a.category.toLowerCase() === b.category.toLowerCase();
}

const familyKey = (l: PreparedListing) => [l.brandKey, l.attributes.productType ?? "", l.model.join(" ")].join("|");

/** Holds corpus statistics; compare() is the single scoring path for grouping and the inspector. */
export class PairScorer {
  private readonly tokens: string[][];
  private readonly wordVectors: SparseVector[];
  private readonly charVectors: SparseVector[];

  private readonly expected = new Map<string, Set<AttributeKey>>();

  constructor(readonly listings: PreparedListing[]) {
    this.tokens = listings.map((l) => tokenize(l.normalizedTitle));
    const grams = listings.map((l) => charNgrams(l.normalizedTitle));
    const words = new TfidfVectorizer(this.tokens);
    const chars = new TfidfVectorizer(grams);
    this.wordVectors = this.tokens.map((t) => words.transform(t));
    this.charVectors = grams.map((g) => chars.transform(g));

    const families = new Map<string, PreparedListing[]>();
    for (const l of listings) families.set(familyKey(l), [...(families.get(familyKey(l)) ?? []), l]);
    for (const [key, members] of families) {
      this.expected.set(key, new Set([...VARIANT_KEYS].filter(
        (k) => members.filter((m) => m.attributes[k]).length * 2 >= members.length,
      )));
    }
  }

  compare(i: number, j: number): PairResult {
    const a = this.listings[i];
    const b = this.listings[j];
    const { textWeights: tw, finalWeights: fw } = CONFIG;
    const word = cosine(this.wordVectors[i], this.wordVectors[j]);
    const char = cosine(this.charVectors[i], this.charVectors[j]);
    const fuzzy = fuzzySimilarity(this.tokens[i], this.tokens[j]);
    const text = tw.word * word + tw.char * char + tw.fuzzy * fuzzy;

    const attrs = compareAttributes(a, b, this.expected.get(familyKey(a)));
    const model = compareModels(a.model, b.model);
    const final = fw.text * text + fw.attribute * attrs.score + fw.model * model.score;

    const matching = [...attrs.matching];
    const conflicts = [...attrs.conflicts];
    const missing = [...attrs.missing];
    if (a.brandKey === b.brandKey) {
      if (a.brandKey) matching.unshift(`Brand: ${a.brandKey}`);
    } else conflicts.unshift(`Brand: ${a.brandKey || "unknown"} vs ${b.brandKey || "unknown"}`);
    if (model.status === "same") matching.unshift(`Model: ${model.note}`);
    if (model.status === "conflict") conflicts.unshift(`Model: ${model.note}`);
    if (model.status === "uncertain") missing.unshift(`Model: ${model.note}`);

    const textOk = text >= CONFIG.minTextScore;
    let decision: Decision = "different";
    if (conflicts.length === 0 && textOk) {
      const complete = model.status === "same" && !attrs.missingVariant;
      if (complete && final >= CONFIG.matchThreshold) decision = "match";
      else if (final >= CONFIG.reviewThreshold) decision = "review";
    }
    const onlyMissing = decision === "review" && model.status === "same" && attrs.missingVariant;

    let explanation: string;
    if (conflicts.length) explanation = `Kept apart because of a conflict in ${conflicts.join("; ")}.`;
    else if (decision === "match") explanation = `Same product: no conflicts, and the final score ${final.toFixed(2)} clears ${CONFIG.matchThreshold}.`;
    else if (decision === "review") explanation = `Possible match, needs review. ${missing.length ? `Unconfirmed: ${missing.join("; ")}.` : `Final score ${final.toFixed(2)} is below ${CONFIG.matchThreshold}.`}`;
    else explanation = `Not enough evidence: final score ${final.toFixed(2)}, text similarity ${text.toFixed(2)}.`;

    return {
      a: a.id, b: b.id, word, char, fuzzy, text, attribute: attrs.score, model: model.score, final,
      matching, conflicts, missing, decision, onlyMissing, explanation,
    };
  }
}
