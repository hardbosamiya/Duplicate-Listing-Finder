import { describe, expect, it } from "vitest";
import { buildBrandMap, charNgrams, cleanText, editDistance, isTypoOf } from "../lib/preprocessing";
import { fuzzySimilarity } from "../lib/similarity";
import { cosine, TfidfVectorizer } from "../lib/tfidf";

describe("normalisation", () => {
  it.each([
    ["128 GB", "128gb"], ["8GB/256GB", "8gb 256gb"], ["8gb + 256gb", "8gb 256gb"], ["1.2 Litre", "1.2l"],
    ["10,000 mAh", "10000mah"], ["9 Watt", "9w"], ["Nexa P7 | 100% Genuine", "nexa p7"], ["Nexa P7 (Latest 2026 Model)", "nexa p7"],
    ["ＮＥＸＡ　P7", "nexa p7"], ["", ""],
  ])("%s", (raw, clean) => expect(cleanText(raw)).toBe(clean));

  it("maps rare brand misspellings to the common one, but not comparable brands", () => {
    expect(buildBrandMap(["Nexa", "Nexa", "NEXA", "Nexaa"]).get("nexaa")).toBe("nexa");
    expect(buildBrandMap(["Nexa", "Nexaa"]).get("nexaa")).toBe("nexaa");
  });
  it("never treats a differing digit as a typo", () => {
    expect(isTypoOf("smartphoen", "smartphone")).toBe(true);
    expect(isTypoOf("m2000", "m3000")).toBe(false);
    expect(editDistance("ab", "ba")).toBe(1);
  });
});

describe("similarity measures", () => {
  const docs = [["nexa", "p7"], ["nexa", "p8"], ["nexa", "case"]];
  const v = new TfidfVectorizer(docs);

  it("weights rare terms above common ones", () => expect(v.idf("p7")).toBeGreaterThan(v.idf("nexa")));
  it("matches a hand-computed cosine", () => {
    const common = 1; // ln(4/4) + 1
    const rare = Math.log(4 / 2) + 1;
    expect(cosine(v.transform(docs[0]), v.transform(docs[1]))).toBeCloseTo(common / (common + rare * rare), 10);
  });
  it("handles identical, disjoint and empty vectors", () => {
    expect(cosine(v.transform(docs[0]), v.transform(docs[0]))).toBeCloseTo(1);
    expect(cosine(v.transform(["p7"]), v.transform(["p8"]))).toBe(0);
    expect(cosine(v.transform([]), v.transform(docs[0]))).toBe(0);
  });
  it("character n-grams survive a typo that whole words do not", () => {
    const a = charNgrams("smartphone");
    const b = charNgrams("smartphoen");
    const chars = new TfidfVectorizer([a, b]);
    expect(cosine(chars.transform(a), chars.transform(b))).toBeGreaterThan(0.4);
  });
  it("fuzzy score ignores order, tolerates typos and is strict about numbers", () => {
    expect(fuzzySimilarity(["a", "b"], ["b", "a"])).toBe(1);
    expect(fuzzySimilarity(["smartphone"], ["smartphoen"])).toBeCloseTo(0.9);
    expect(fuzzySimilarity(["10000mah"], ["20000mah"])).toBe(0);
    expect(fuzzySimilarity([], ["a"])).toBe(0);
  });
});
