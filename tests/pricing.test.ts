import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseListings } from "../lib/csv";
import { analyzeListings } from "../lib/matcher";
import { comparePrices, summarizePrices } from "../lib/pricing";
import { listing } from "./helpers";

const phone = (price: number | null, seller: string, model = "P7") =>
  listing(`Nexa ${model} 5G Smartphone (8GB/256GB, Black)`, { price, seller });
const compare = (...listings: ReturnType<typeof phone>[]) => comparePrices(analyzeListings(listings).groups);

describe("price comparison", () => {
  it("sorts by price and calculates savings", () => {
    const [c] = compare(phone(20000, "A"), phone(15000, "B"), phone(16000, "a "));
    expect(c.listings.map((l) => l.price)).toEqual([15000, 16000, 20000]);
    expect(c).toMatchObject({ lowest: 15000, highest: 20000, average: 17000, savings: 5000, savingsPercent: 25, sellers: 2 });
  });
  it("leaves out missing and zero prices but still lists them, last", () => {
    const [c] = compare(phone(0, "A"), phone(null, "B"), phone(900, "C"), phone(1000, "D"));
    expect(c.listings.map((l) => l.price)).toEqual([900, 1000, 0, null]);
    expect(c).toMatchObject({ priced: 2, lowest: 900, average: 950, savings: 100, savingsPercent: 10 });
  });
  it("claims no savings without two usable prices", () => {
    expect(compare(phone(null, "A"), phone(500, "B"))[0]).toMatchObject({ lowest: 500, savings: null, savingsPercent: null });
    expect(compare(phone(null, "A"), phone(0, "B"))[0]).toMatchObject({ lowest: null, average: null, savings: null });
  });
  it("ignores singletons and summarises per product", () => {
    const cs = compare(phone(100, "A"), phone(80, "B"), phone(200, "A", "P8"), phone(100, "A", "P8"), phone(999, "A", "P9"));
    expect(cs).toHaveLength(2);
    expect(summarizePrices(cs)).toEqual({ multiSellerProducts: 1, averageSavings: 60, maximumSavings: 100, averageDifferencePercent: 35 });
    expect(summarizePrices([])).toEqual({ multiSellerProducts: 0, averageSavings: null, maximumSavings: null, averageDifferencePercent: null });
  });
});

const file = join(process.cwd(), "data", "listings.csv");
it.skipIf(!existsSync(file))("covers every duplicate group in the assessment data", () => {
  const { groups, summary } = analyzeListings(parseListings(readFileSync(file, "utf8")).listings);
  const cs = comparePrices(groups);
  expect(cs).toHaveLength(summary.duplicateGroups);
  expect(cs.reduce((n, c) => n + c.listings.length, 0)).toBe(summary.listingsInDuplicateGroups);
  for (const c of cs) expect(c.savings, c.group.id).toBe(c.group.maxPrice! - c.group.minPrice!);
});
