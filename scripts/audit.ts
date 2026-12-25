/** Prints the evidence needed to judge grouping quality by eye. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseListings } from "../lib/csv";
import { analyzeListings, prepareListings } from "../lib/matcher";
import { PairScorer, sameBlock } from "../lib/similarity";

const { listings } = parseListings(readFileSync(join(process.cwd(), "data", "listings.csv"), "utf8"));
const prepared = prepareListings(listings);
const { groups, ambiguous } = analyzeListings(listings);
const show = (n: number | null) => n?.toFixed(3) ?? "n/a";

console.log("== Models extracted per type (count)");
const models = new Map<string, number>();
for (const p of prepared) {
  const k = `${p.brandKey} / ${p.attributes.productType ?? "?"} / ${p.model.join(" ") || "?"}`;
  models.set(k, (models.get(k) ?? 0) + 1);
}
console.log([...models].sort().map(([k, n]) => `${k} (${n})`).join("\n"));

console.log("\n== Attribute coverage per product type");
for (const type of [...new Set(prepared.map((p) => p.attributes.productType ?? "?"))].sort()) {
  const rows = prepared.filter((p) => (p.attributes.productType ?? "?") === type);
  const counts: Record<string, number> = {};
  rows.forEach((r) => Object.keys(r.attributes).forEach((k) => (counts[k] = (counts[k] ?? 0) + 1)));
  console.log(type, rows.length, JSON.stringify(counts));
}
console.log("\n== Title/details contradictions", prepared.filter((p) => p.contradictions.length).map((p) => p.id));

console.log("\n== Groups");
for (const g of groups) console.log(`${g.id} n=${g.count} conf=${show(g.confidence)} ${g.minPrice}-${g.maxPrice} | ${g.brand} ${g.model} | ${Object.values(g.attributes).join(", ")}`);

console.log("\n== Five weakest groups");
for (const g of groups.filter((x) => x.count > 1).sort((a, b) => a.confidence! - b.confidence!).slice(0, 5)) {
  console.log(g.id, show(g.confidence), g.members.map((m) => `\n   ${m.title} | ${m.details}`).join(""));
}
console.log("\n== Price spread above 1.35x (possible false merge)");
for (const g of groups) if (g.minPrice && g.maxPrice && g.maxPrice / g.minPrice > 1.35) console.log(g.id, g.minPrice, g.maxPrice, g.title);

console.log("\n== Sent to review");
for (const x of ambiguous) console.log(show(x.pair.final), x.titleA, "<>", x.titleB, "|", x.pair.missing.join("; "));

const scorer = new PairScorer(prepared);
const near = new Map<string, { n: number; best: number; example: string }>();
const nonConflictRejected: string[] = [];
const matchScores: number[] = [];
prepared.forEach((a, i) => {
  for (let j = i + 1; j < prepared.length; j++) {
    if (!sameBlock(a, prepared[j])) continue;
    const r = scorer.compare(i, j);
    if (r.decision === "match") matchScores.push(r.final);
    if (r.decision !== "different") continue;
    if (!r.conflicts.length) nonConflictRejected.push(`${r.final.toFixed(3)} ${a.title} <> ${prepared[j].title}`);
    if (r.conflicts.length === 1 && r.text > 0.8) {
      const k = r.conflicts[0];
      const e = near.get(k) ?? { n: 0, best: 0, example: "" };
      e.n++;
      if (r.text > e.best) [e.best, e.example] = [r.text, `${a.title} | ${a.details} <> ${prepared[j].title} | ${prepared[j].details}`];
      near.set(k, e);
    }
  }
});
matchScores.sort((a, b) => a - b);
console.log("\n== Match score range", show(matchScores[0]), show(matchScores.at(-1) ?? null), "pairs", matchScores.length);
console.log("\n== Rejected with no conflict", nonConflictRejected.length, nonConflictRejected.slice(0, 10));
console.log("\n== High text similarity, rejected by a single conflict");
for (const [k, e] of [...near].sort((a, b) => b[1].best - a[1].best)) console.log(`${e.best.toFixed(3)} x${e.n} ${k}\n      ${e.example}`);
