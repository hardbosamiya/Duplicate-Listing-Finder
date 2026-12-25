import type { PairResult } from "./types";

export interface ScoredPair {
  i: number;
  j: number;
  result: PairResult;
}

/**
 * Deterministic complete-linkage grouping.
 *
 * Pairs are visited strongest first, and two clusters merge only if every cross pair is itself a
 * match. A~B and B~C therefore never pull in C when A and C conflict.
 */
export function groupListings(count: number, pairs: ScoredPair[]): number[][] {
  const key = (i: number, j: number) => (i < j ? i * count + j : j * count + i);
  const byKey = new Map(pairs.map((p) => [key(p.i, p.j), p.result]));
  const clusterOf = Array.from({ length: count }, (_, i) => i);
  const clusters = new Map<number, number[]>(clusterOf.map((i) => [i, [i]]));

  const everyCross = (x: number[], y: number[], ok: (r: PairResult) => boolean) =>
    x.every((i) => y.every((j) => {
      const r = byKey.get(key(i, j));
      return r !== undefined && ok(r);
    }));
  const merge = (a: number, b: number) => {
    const [keep, drop] = a < b ? [a, b] : [b, a];
    for (const i of clusters.get(drop)!) clusterOf[i] = keep;
    clusters.set(keep, [...clusters.get(keep)!, ...clusters.get(drop)!]);
    clusters.delete(drop);
  };

  const matches = pairs
    .filter((p) => p.result.decision === "match")
    .sort((p, q) => q.result.final - p.result.final || p.i - q.i || p.j - q.j);
  for (const { i, j } of matches) {
    const a = clusterOf[i];
    const b = clusterOf[j];
    if (a !== b && everyCross(clusters.get(a)!, clusters.get(b)!, (r) => r.decision === "match")) merge(a, b);
  }

  // A listing that omits a spec joins a product only when exactly one product could fit it.
  const options = new Map<number, Set<number>>();
  for (const { i, j, result } of pairs) {
    if (!result.onlyMissing) continue;
    const a = clusterOf[i];
    const b = clusterOf[j];
    if (a === b || options.get(a)?.has(b)) continue;
    if (!everyCross(clusters.get(a)!, clusters.get(b)!, (r) => r.decision === "match" || r.onlyMissing)) continue;
    for (const [x, y] of [[a, b], [b, a]]) options.set(x, (options.get(x) ?? new Set()).add(y));
  }
  for (const [a, set] of [...options].sort((x, y) => x[0] - y[0])) {
    if (set.size !== 1) continue;
    const [b] = set;
    if (a < b && options.get(b)?.size === 1) merge(a, b);
  }

  return [...clusters.values()].map((c) => c.sort((x, y) => x - y)).sort((x, y) => x[0] - y[0]);
}
