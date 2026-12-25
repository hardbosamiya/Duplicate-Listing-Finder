import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseListings, toGroupsCsv } from "../lib/csv";
import { analyzeListings } from "../lib/matcher";

const file = join(process.cwd(), "data", "listings.csv");
const output = join(process.cwd(), "outputs", "groups.csv");

// The dataset is private, so a fresh clone may not have it. Vitest then reports these as skipped.
describe.skipIf(!existsSync(file))("all 500 assessment listings", () => {
  const { listings, validation } = existsSync(file) ? parseListings(readFileSync(file, "utf8")) : { listings: [], validation: null };
  const { groups, summary } = analyzeListings(listings);
  const csv = toGroupsCsv(listings, groups);

  it("reads every row without issues", () => {
    expect(validation).toMatchObject({ totalRows: 500, validRows: 500, excludedRows: 0, issues: [] });
  });
  it("writes id,group_id with every id exactly once and no blanks", () => {
    const [header, ...rows] = csv.trimEnd().split("\n").map((l) => l.split(","));
    expect(header).toEqual(["id", "group_id"]);
    expect(rows).toHaveLength(500);
    expect(rows.map((r) => r[0])).toEqual(listings.map((l) => l.id));
    expect(new Set(rows.map((r) => r[0])).size).toBe(500);
    expect(rows.every((r) => r.length === 2 && /^G\d{3}$/.test(r[1]))).toBe(true);
    expect(new Set(rows.map((r) => r[1])).size).toBe(summary.distinctProducts);
  });
  it("is deterministic and matches the committed file", () => {
    expect(toGroupsCsv(listings, analyzeListings(listings).groups)).toBe(csv);
    expect(readFileSync(output, "utf8")).toBe(csv);
  });
  it("has a consistent summary", () => {
    const multi = groups.filter((g) => g.count > 1);
    expect(summary.duplicateGroups + summary.singletonGroups).toBe(summary.distinctProducts);
    expect(summary.duplicateGroups).toBe(multi.length);
    expect(summary.listingsInDuplicateGroups + summary.singletonGroups).toBe(500);
    expect(summary.redundantListings).toBe(500 - groups.length);
    expect(summary.averageConfidence).toBeCloseTo(multi.reduce((s, g) => s + g.confidence!, 0) / multi.length);
  });
  it("has no conflicting model or attribute inside any group", () => {
    for (const g of groups) {
      expect(new Set(g.members.map((m) => m.model.join(" "))).size, g.id).toBe(1);
      expect(new Set(g.members.map((m) => JSON.stringify(Object.entries({ ...m.attributes, connectivity: "" }).sort()))).size, g.id).toBe(1);
    }
  });
  it("shows no price outliers inside groups (price is never used for matching)", () => {
    for (const g of groups) expect(g.maxPrice! / g.minPrice!, g.id).toBeLessThan(1.35);
  });
});
