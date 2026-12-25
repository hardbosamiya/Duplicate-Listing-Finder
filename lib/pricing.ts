import type { GroupMember, ProductGroup } from "./types";

export interface PriceComparison {
  group: ProductGroup;
  /** Cheapest first; listings without a usable price come last. */
  listings: GroupMember[];
  sellers: number;
  /** How many listings have a usable price. */
  priced: number;
  lowest: number | null;
  highest: number | null;
  average: number | null;
  /** Highest minus lowest; null unless at least two listings have a usable price. */
  savings: number | null;
  /** Savings as a percentage of the highest price. */
  savingsPercent: number | null;
}

export interface PriceSummary {
  multiSellerProducts: number;
  averageSavings: number | null;
  maximumSavings: number | null;
  averageDifferencePercent: number | null;
}

/** Zero is treated as "no price": it would otherwise look like a 100% saving. */
export const isUsablePrice = (price: number | null): price is number =>
  price !== null && Number.isFinite(price) && price > 0;

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/** One comparison per group of two or more listings, using the matcher's groups as they are. */
export function comparePrices(groups: ProductGroup[]): PriceComparison[] {
  return groups.filter((g) => g.count > 1).map((group) => {
    const rank = (m: GroupMember) => (isUsablePrice(m.price) ? m.price : Infinity);
    const listings = [...group.members].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
    const prices = listings.map((m) => m.price).filter(isUsablePrice);
    const lowest = prices.length ? prices[0] : null;
    const highest = prices.length ? prices[prices.length - 1] : null;
    const savings = prices.length > 1 ? prices[prices.length - 1] - prices[0] : null;
    return {
      group, listings, lowest, highest, savings,
      sellers: new Set(group.members.map((m) => m.seller.trim().toLowerCase()).filter(Boolean)).size,
      priced: prices.length,
      average: mean(prices),
      savingsPercent: savings !== null && highest ? (savings / highest) * 100 : null,
    };
  });
}

export function summarizePrices(comparisons: PriceComparison[]): PriceSummary {
  const savings = comparisons.flatMap((c) => (c.savings === null ? [] : [c.savings]));
  return {
    multiSellerProducts: comparisons.filter((c) => c.sellers > 1).length,
    averageSavings: mean(savings),
    maximumSavings: savings.length ? Math.max(...savings) : null,
    averageDifferencePercent: mean(comparisons.flatMap((c) => (c.savingsPercent === null ? [] : [c.savingsPercent]))),
  };
}
