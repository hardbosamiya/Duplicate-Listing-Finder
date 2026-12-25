import { CONFIG } from "./config";
import { ATTRIBUTE_LABELS, prepareListing } from "./attributes";
import { groupListings, type ScoredPair } from "./grouping";
import { buildBrandMap } from "./preprocessing";
import { PairScorer, sameBlock } from "./similarity";
import type {
  AmbiguousMatch, AnalysisResult, AttributeKey, Attributes, GroupMember, Listing, PreparedListing, ProductGroup,
} from "./types";

/** Thrown for inputs we refuse for size reasons; the message is safe to show to users. */
export class InputLimitError extends Error {}

export function prepareListings(listings: Listing[]): PreparedListing[] {
  const brandMap = buildBrandMap(listings.map((l) => l.brand));
  const brands = [...new Set(brandMap.values())].sort();
  return listings.map((l) => prepareListing(l, brandMap, brands));
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function analyzeListings(listings: Listing[]): AnalysisResult {
  const started = performance.now();
  const prepared = prepareListings(listings);
  const scorer = new PairScorer(prepared);

  const blocks = new Map<string, number[]>();
  prepared.forEach((l, i) => blocks.set(l.brandKey, [...(blocks.get(l.brandKey) ?? []), i]));
  let possible = 0;
  for (const b of blocks.values()) possible += (b.length * (b.length - 1)) / 2;
  if (possible > CONFIG.maxCandidatePairs) {
    throw new InputLimitError("Too many listings share one brand for in-memory matching. Split the file and try again.");
  }

  const pairs: ScoredPair[] = [];
  let candidatePairs = 0;
  for (const block of blocks.values()) {
    for (let x = 0; x < block.length; x++) {
      for (let y = x + 1; y < block.length; y++) {
        const [i, j] = [block[x], block[y]];
        if (!sameBlock(prepared[i], prepared[j])) continue;
        candidatePairs++;
        const result = scorer.compare(i, j);
        if (result.decision !== "different") pairs.push({ i, j, result });
      }
    }
  }

  const clusters = groupListings(prepared.length, pairs);
  const width = Math.max(3, String(clusters.length).length);
  const groupIdOf = new Map<number, string>();
  const groups: ProductGroup[] = clusters.map((cluster, n) => {
    const id = `G${String(n + 1).padStart(width, "0")}`;
    cluster.forEach((i) => groupIdOf.set(i, id));
    return buildGroup(id, cluster, scorer);
  });

  // One entry per pair of groups, keeping the strongest evidence.
  const ambiguous = new Map<string, AmbiguousMatch>();
  for (const { i, j, result } of pairs) {
    const [groupA, groupB] = [groupIdOf.get(i)!, groupIdOf.get(j)!];
    if (groupA === groupB) continue;
    const key = [groupA, groupB].sort().join("|");
    const current = ambiguous.get(key);
    if (!current || result.final > current.pair.final) {
      ambiguous.set(key, { pair: result, groupA, groupB, titleA: prepared[i].title, titleB: prepared[j].title });
    }
  }

  const duplicates = groups.filter((g) => g.count > 1);
  const confidences = duplicates.map((g) => g.confidence!);
  return {
    summary: {
      totalListings: prepared.length,
      distinctProducts: groups.length,
      duplicateGroups: duplicates.length,
      singletonGroups: groups.length - duplicates.length,
      listingsInDuplicateGroups: duplicates.reduce((s, g) => s + g.count, 0),
      redundantListings: prepared.length - groups.length,
      averageConfidence: confidences.length ? mean(confidences) : null,
      minimumConfidence: confidences.length ? Math.min(...confidences) : null,
      candidatePairs,
      matchedPairs: pairs.filter((p) => p.result.decision === "match").length,
      ambiguousMatches: ambiguous.size,
      processingMs: Math.round(performance.now() - started),
    },
    groups,
    ambiguous: [...ambiguous.values()].sort((x, y) => y.pair.final - x.pair.final).slice(0, CONFIG.maxAmbiguous),
  };
}

function buildGroup(id: string, cluster: number[], scorer: PairScorer): ProductGroup {
  const listings = cluster.map((i) => scorer.listings[i]);
  const scores: number[][] = cluster.map(() => []);
  const all: number[] = [];
  const notes = new Set<string>();
  for (let x = 0; x < cluster.length; x++) {
    for (let y = x + 1; y < cluster.length; y++) {
      const r = scorer.compare(cluster[x], cluster[y]);
      scores[x].push(r.final);
      scores[y].push(r.final);
      all.push(r.final);
      r.missing.forEach((m) => notes.add(m));
    }
  }
  const members: GroupMember[] = listings.map((l, x) => ({ ...l, confidence: scores[x].length ? mean(scores[x]) : null }));
  // The most central listing represents the group; ties go to the earliest row.
  const best = members.reduce((p, q) => ((q.confidence ?? 0) > (p.confidence ?? 0) + 1e-9 ? q : p));

  const attributes: Attributes = {};
  for (const key of Object.keys(ATTRIBUTE_LABELS) as AttributeKey[]) {
    const value = listings.find((l) => l.attributes[key])?.attributes[key];
    if (value) attributes[key] = value;
  }
  const prices = listings.flatMap((l) => (l.price === null ? [] : [l.price]));
  const model = best.model.join(" ");
  const shared = (Object.keys(attributes) as AttributeKey[])
    .filter((k) => k !== "productType" && listings.every((l) => l.attributes[k] === attributes[k]))
    .map((k) => `${ATTRIBUTE_LABELS[k].toLowerCase()} ${attributes[k]}`);
  const explanation = cluster.length === 1
    ? "No other listing matched this one closely enough without a conflicting attribute."
    : `All ${cluster.length} listings agree on model "${model}" and on ${shared.join(", ")}. Every pair was checked and none conflicts.${notes.size ? ` Not stated by everyone: ${[...notes].join("; ")}.` : ""}`;

  return {
    id, title: best.title, brand: best.brand || best.brandKey, category: best.category, count: cluster.length,
    // Half the average pair, half the weakest pair, so one doubtful member pulls the group down.
    confidence: all.length ? 0.5 * mean(all) + 0.5 * Math.min(...all) : null,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    attributes, model, explanation, members,
  };
}
