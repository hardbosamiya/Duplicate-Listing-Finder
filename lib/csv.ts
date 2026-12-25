import Papa from "papaparse";
import type { Listing, ProductGroup, ValidationIssue, ValidationReport } from "./types";

export const REQUIRED_COLUMNS = ["id", "seller", "brand", "category", "title", "details", "price"] as const;

/** Thrown when a file cannot be used at all; the message is safe to show to users. */
export class CsvError extends Error {}

export function parseListings(csv: string): { listings: Listing[]; validation: ValidationReport } {
  if (!csv.trim()) throw new CsvError("The CSV is empty.");
  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase(),
  });
  const fields = parsed.meta.fields ?? [];
  const absent = REQUIRED_COLUMNS.filter((c) => !fields.includes(c));
  if (absent.length) throw new CsvError(`Missing required column${absent.length > 1 ? "s" : ""}: ${absent.join(", ")}.`);
  if (parsed.data.length === 0) throw new CsvError("The CSV has a header but no listings.");

  const issues: ValidationIssue[] = [];
  const malformed = new Map(parsed.errors.map((e) => [e.row ?? 0, e.message]));
  const seen = new Map<string, number>();
  const listings: Listing[] = [];
  let missingDetails = 0;

  parsed.data.forEach((record, index) => {
    const row = index + 1;
    const get = (k: string) => (record[k] ?? "").trim();
    const id = get("id");
    const report = (severity: ValidationIssue["severity"], message: string) => issues.push({ row, id, severity, message });

    if (!id) return void report("error", "Missing id. Row excluded.");
    if (seen.has(id)) return void report("error", `Duplicate id, first used in row ${seen.get(id)}. Row excluded.`);
    if (!get("title")) return void report("error", "Missing title. Row excluded.");
    seen.set(id, row);
    if (malformed.has(index)) report("warning", `Malformed row: ${malformed.get(index)}.`);

    const rawPrice = get("price").replace(/[,\s\u20b9]/g, "");
    const price = rawPrice === "" ? NaN : Number(rawPrice);
    const validPrice = Number.isFinite(price) && price >= 0;
    if (!validPrice) report("warning", `Price "${get("price")}" is not a valid number. Listing kept without a price.`);
    if (!get("brand")) report("warning", "Missing brand.");
    if (!get("category")) report("warning", "Missing category.");
    if (!get("details")) missingDetails++;

    // Titles keep their original text; only surrounding whitespace is dropped.
    listings.push({
      id, seller: get("seller"), brand: get("brand"), category: get("category"),
      title: get("title"), details: get("details"), price: validPrice ? price : null,
    });
  });
  if (listings.length === 0) throw new CsvError("No valid listings found. Every row is missing an id or a title.");

  return {
    listings,
    validation: {
      totalRows: parsed.data.length,
      validRows: listings.length,
      excludedRows: parsed.data.length - listings.length,
      missingDetails,
      categories: tally(listings.map((l) => l.category || "(none)")),
      brands: tally(listings.map((l) => l.brand || "(none)")),
      issues,
    },
  };
}

function tally(values: string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
}

/** The mandatory deliverable: exactly id,group_id, in the order the listings were supplied. */
export function toGroupsCsv(listings: Pick<Listing, "id">[], groups: ProductGroup[]): string {
  const groupOf = new Map(groups.flatMap((g) => g.members.map((m) => [m.id, g.id] as const)));
  const data = listings.map((l) => {
    const group = groupOf.get(l.id);
    if (!group) throw new Error(`Listing ${l.id} has no group`);
    return [l.id, group];
  });
  return Papa.unparse({ fields: ["id", "group_id"], data }, { newline: "\n" }) + "\n";
}

export function toDetailedCsv(groups: ProductGroup[]): string {
  return Papa.unparse(
    groups.flatMap((g) => g.members.map((m) => ({
      group_id: g.id, id: m.id, title: m.title, seller: m.seller, price: m.price ?? "",
      group_size: g.count,
      listing_confidence: m.confidence?.toFixed(3) ?? "n/a",
      group_confidence: g.confidence?.toFixed(3) ?? "n/a",
      explanation: g.explanation,
    }))),
    { newline: "\n", escapeFormulae: true },
  ) + "\n";
}
