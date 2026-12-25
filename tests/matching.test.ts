import { describe, expect, it } from "vitest";
import { analyzeListings, prepareListings } from "../lib/matcher";
import { groupListings, type ScoredPair } from "../lib/grouping";
import type { Listing, PairResult } from "../lib/types";
import { compare, listing, partition } from "./helpers";

const shoe = { brand: "Trekline", category: "Footwear" };
const bank = { brand: "Volta", category: "Electronics" };
const home = { brand: "Snuggle", category: "Home" };
const kitchen = { brand: "Pristine", category: "Kitchen" };

describe("pairs that are the same product", () => {
  const cases: [string, Listing, Listing][] = [
    ["identical titles", listing("Nexa P7 5G Smartphone (8GB/256GB, Black)"), listing("Nexa P7 5G Smartphone (8GB/256GB, Black)")],
    ["reordered words", listing("5G Smartphone Nexa P7 - Black | 8GB/256GB"), listing("Nexa P7 Black 8GB/256GB 5G Smartphone")],
    ["spelling mistakes in type and brand", listing("5G Smartphoen Nexaa Note 11 - Silver | 8GB/256GB"), listing("Nexa Note 11 5G Smartphone (8GB/256GB, Silver)")],
    ["different memory formats", listing("Nexa P8 5G Smartphone (6gb + 128gb, Blue)"), listing("Nexa P8 5G Smartphone (6GB RAM, 128GB Storage, Blue)")],
    ["marketing noise", listing("Nexa P7 5G Smartphone (8GB/256GB, Black) [Bill + Warranty] - asli product, sealed ✅ Fast Delivery"), listing("Nexa P7 5G Smartphone (8GB/256GB, Black)")],
    ["specs in details instead of title", listing("Nexa P7 5G Smartphone", { details: "Black; 8GB 256GB" }), listing("P7 5G Smartphone (8GB/256GB, Black)")],
    ["colour synonyms", listing("Nexa P7 5G Smartphone (8GB/256GB, Midnight Black)"), listing("Nexa P7 5G Smartphone (8GB/256GB, Black)")],
    ["brand left out of the title", listing("Trail 2 UK 8 Grey Running Shoes for Men", shoe), listing("Trekline Trail 2 Running Shoes for Men (Size UK 8, Grey)", shoe)],
    ["litres and millilitres", listing("QuickBoil Electric Kettle 1.5L", kitchen), listing("Pristine QuickBoil Electric Kettle (1500 ml)", kitchen)],
    ["renewed wording", listing("(Renewed) Nexa P8 5G Smartphone (8GB/256GB, Black)"), listing("Nexa P8 5G Smartphone (8GB/256GB, Black) Certified Renewed")],
  ];
  it.each(cases)("%s", (_, a, b) => expect(compare(a, b)).toMatchObject({ decision: "match", conflicts: [] }));
});

describe("pairs that are different products", () => {
  const cases: [string, Listing, Listing, string][] = [
    ["model number", listing("Nexa P7 5G Smartphone (8GB/256GB, Black)"), listing("Nexa P8 5G Smartphone (8GB/256GB, Black)"), "Model"],
    ["Pro suffix", listing("Nexa Note 11 5G Smartphone (6GB/128GB, Black)"), listing("Nexa Note 11 Pro 5G Smartphone (6GB/128GB, Black)"), "Model"],
    ["attached suffix", listing("Zentro Z5 Smartphone (6GB/128GB, Green)", { brand: "Zentro" }), listing("Zentro Z5s Smartphone (6GB/128GB, Green)", { brand: "Zentro" }), "Model"],
    ["RAM", listing("Nexa P7 5G Smartphone (6GB/128GB, Black)"), listing("Nexa P7 5G Smartphone (8GB/128GB, Black)"), "RAM"],
    ["storage", listing("Nexa P7 5G Smartphone (8GB/128GB, Black)"), listing("Nexa P7 5G Smartphone (8GB/256GB, Black)"), "Storage"],
    ["shoe size", listing("Runner 4 Running Shoes for Men (Grey, UK 8)", shoe), listing("Runner 4 Running Shoes for Men (Grey, UK 10)", shoe), "Shoe size"],
    ["battery capacity", listing("PowerGo Power Bank (Black, 10000mAh)", bank), listing("PowerGo Power Bank (Black, 20000 mAh)", bank), "Battery"],
    ["pack quantity", listing("PowerGo Power Bank (Black, 10000mAh)", bank), listing("PowerGo Power Bank (Black, 10000mAh) Combo Set of 2", bank), "Pack quantity"],
    ["colour", listing("Nexa P7 5G Smartphone (8GB/256GB, Black)"), listing("Nexa P7 5G Smartphone (8GB/256GB, Silver)"), "Colour"],
    ["condition", listing("Nexa P7 5G Smartphone (8GB/256GB, Black)"), listing("Nexa P7 5G Smartphone (8GB/256GB, Black) - Refurbished"), "Condition"],
    ["wattage", listing("InduCook 1600W Induction Cooktop", kitchen), listing("InduCook 2000 Watt Induction Cooktop", kitchen), "Wattage"],
    ["phone and its case", listing("Nexa P7 Smartphone"), listing("Silicone Case Compatible with Nexa P7"), "Product type"],
  ];
  it.each(cases)("%s", (_, a, b, label) => {
    const r = compare(a, b);
    expect(r.decision).toBe("different");
    expect(r.conflicts.join()).toContain(label);
    expect(partition([a, b])).toHaveLength(2);
  });
});

describe("attribute extraction", () => {
  const attributes = (l: Listing) => prepareListings([l])[0];

  it("reads bed size from details, where the product type is only in the title", () => {
    // Regression: a King was once merged with a Double because this size was dropped.
    const l = attributes(listing("Snuggle Cotton Classic Bedsheet with 2 Pillow Covers", { ...home, details: "King; Indigo" }));
    expect(l.attributes).toMatchObject({ bedSize: "king", color: "indigo", packQuantity: "1", includedItems: "2 pillow covers" });
  });
  it("keeps the original title and flags a title that contradicts the details", () => {
    const l = attributes(listing("Nexa P7 5G Smartphone (Black)", { details: "Red" }));
    expect(l.title).toBe("Nexa P7 5G Smartphone (Black)");
    expect(l.contradictions).toHaveLength(1);
  });
});

describe("incomplete listings", () => {
  const full = (storage: string) => listing(`Nexa P7 5G Smartphone (8GB/${storage}, Black)`);
  const vague = () => listing("Nexa P7 5G Smartphone (Black)");

  it("a missing attribute is not a conflict, but is not proof either", () => {
    expect(compare(full("256GB"), vague())).toMatchObject({ decision: "review", conflicts: [], onlyMissing: true });
  });
  it("joins the only product it could be", () => {
    expect(partition([full("256GB"), full("256GB"), vague()])).toEqual([[0, 1, 2]]);
  });
  it("stays separate and goes to review when several products fit", () => {
    const listings = [full("128GB"), full("256GB"), vague()];
    expect(partition(listings)).toEqual([[0], [1], [2]]);
    expect(analyzeListings(listings).ambiguous).toHaveLength(2);
  });
  it("two listings that both omit a spec their siblings state are not merged blindly", () => {
    expect(partition([full("128GB"), full("256GB"), vague(), vague()])).toHaveLength(4);
  });
  it("an unexplained extra model word goes to review", () => {
    const r = compare(listing("QuickBoil Electric Kettle 1.2L", kitchen), listing("QuickBoil Steel Electric Kettle 1.2L", kitchen));
    expect(r.decision).toBe("review");
  });
});

describe("grouping", () => {
  const pair = (i: number, j: number, decision: PairResult["decision"], final: number): ScoredPair =>
    ({ i, j, result: { decision, final, onlyMissing: false } as PairResult });

  it("A~B and B~C do not merge A with a conflicting C", () => {
    expect(groupListings(3, [pair(0, 1, "match", 0.9), pair(1, 2, "match", 0.95)])).toEqual([[0], [1, 2]]);
  });
  it("merges when every pair matches", () => {
    expect(groupListings(3, [pair(0, 1, "match", 0.9), pair(1, 2, "match", 0.9), pair(0, 2, "match", 0.8)])).toEqual([[0, 1, 2]]);
  });
  it("gives a singleton its own group and no confidence", () => {
    const { groups } = analyzeListings([listing("Nexa P7 5G Smartphone (8GB/256GB, Black)")]);
    expect(groups).toMatchObject([{ id: "G001", count: 1, confidence: null }]);
  });
  it("partitions listings the same way whatever their input order", () => {
    const titles = ["Nexa P7 5G Smartphone (8GB/256GB, Black)", "P7 5G Smartphoen 8GB 256GB Midnight Black", "Nexa P7 Pro 5G Smartphone (8GB/256GB, Black)", "P7 Pro 5G Smartphone (Black, 8GB/256GB)"];
    const forward = titles.map((t) => listing(t));
    const ids = (ls: Listing[]) => analyzeListings(ls).groups.map((g) => g.members.map((m) => m.id).sort().join()).sort();
    expect(ids(forward)).toEqual(ids([...forward].reverse()));
    expect(ids(forward)).toHaveLength(2);
  });
  it("handles an empty list", () => {
    expect(analyzeListings([])).toMatchObject({ groups: [], summary: { totalListings: 0, averageConfidence: null } });
  });
});
