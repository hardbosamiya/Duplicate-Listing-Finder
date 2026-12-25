import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseListings, toDetailedCsv, toGroupsCsv } from "../lib/csv";
import { analyzeListings } from "../lib/matcher";

const root = process.cwd();
const { listings, validation } = parseListings(readFileSync(join(root, "data", "listings.csv"), "utf8"));
const { summary, groups, ambiguous } = analyzeListings(listings);

const out = join(root, "outputs");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "groups.csv"), toGroupsCsv(listings, groups));
writeFileSync(join(out, "detailed_results.csv"), toDetailedCsv(groups));
writeFileSync(join(out, "summary.json"), JSON.stringify({
  ...summary,
  excludedRows: validation.excludedRows,
  validationIssues: validation.issues.length,
  ambiguousPairs: ambiguous.map((x) => ({ a: x.pair.a, b: x.pair.b, groupA: x.groupA, groupB: x.groupB, score: Number(x.pair.final.toFixed(3)) })),
}, null, 2) + "\n");

console.log(`Listings processed      ${summary.totalListings}`);
console.log(`Distinct products       ${summary.distinctProducts}`);
console.log(`Groups with duplicates  ${summary.duplicateGroups}`);
console.log(`Singleton products      ${summary.singletonGroups}`);
console.log(`Average confidence      ${summary.averageConfidence?.toFixed(3) ?? "n/a"} (similarity score, not a probability)`);
console.log(`Lowest confidence       ${summary.minimumConfidence?.toFixed(3) ?? "n/a"}`);
console.log(`Pairs for human review  ${summary.ambiguousMatches}`);
console.log(`Processing time         ${summary.processingMs} ms`);
