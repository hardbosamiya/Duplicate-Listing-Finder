import { analyzeListings, prepareListings } from "../lib/matcher";
import { PairScorer } from "../lib/similarity";
import type { Listing } from "../lib/types";

let next = 0;
export function listing(title: string, extra: Partial<Listing> = {}): Listing {
  return { id: `T-${++next}`, seller: "S", brand: "Nexa", category: "Mobiles", title, details: "", price: 100, ...extra };
}
export function compare(a: Listing, b: Listing) {
  return new PairScorer(prepareListings([a, b])).compare(0, 1);
}
/** Partition as sorted arrays of listing indexes, independent of group naming. */
export function partition(listings: Listing[]): number[][] {
  const at = new Map(listings.map((l, i) => [l.id, i]));
  return analyzeListings(listings).groups.map((g) => g.members.map((m) => at.get(m.id)!));
}
