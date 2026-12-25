import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { comparePrices, isUsablePrice, summarizePrices, type PriceComparison as Comparison } from "@/lib/pricing";
import type { ProductGroup } from "@/lib/types";
import { rupees, score, variant } from "./format";
import { MetricCard } from "./metric-card";

const PAGE = 10;
const unique = (xs: string[]) => [...new Set(xs)].sort();
const amount = (n: number | null) => (n === null ? "n/a" : rupees(Math.round(n)));
const percent = (n: number | null) => (n === null ? "n/a" : `${n.toFixed(1)}%`);

const SORTS = {
  savings: ["Highest potential savings", (c: Comparison) => -(c.savings ?? -1)],
  lowest: ["Lowest price", (c: Comparison) => c.lowest ?? Number.MAX_VALUE],
  percent: ["Highest price difference %", (c: Comparison) => -(c.savingsPercent ?? -1)],
} as const;
type Sort = keyof typeof SORTS;

export function PriceComparison({ groups }: { groups: ProductGroup[] }) {
  const comparisons = useMemo(() => comparePrices(groups), [groups]);
  const summary = useMemo(() => summarizePrices(comparisons), [comparisons]);
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<Sort>("savings");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = SORTS[sort][1];
    return comparisons
      .filter(({ group: g }) => {
        if ((brand && g.brand !== brand) || (category && g.category !== category)) return false;
        const text = `${g.brand} ${variant(g)} ${g.members.map((m) => m.title).join(" ")}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => rank(a) - rank(b));
  }, [comparisons, query, brand, category, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0); };
  const select = (id: string, label: string, value: string, set: (v: string) => void, options: string[]) => (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} onChange={(e) => change(set)(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </div>
  );

  return (
    <>
      <section aria-label="Price summary" className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Products from multiple sellers" value={summary.multiSellerProducts} note={`Of ${comparisons.length} products with two or more listings`} />
        <MetricCard label="Average potential savings" value={amount(summary.averageSavings)} note="Highest minus lowest price, per product" />
        <MetricCard label="Maximum potential savings" value={amount(summary.maximumSavings)} />
        <MetricCard label="Average price difference" value={percent(summary.averageDifferencePercent)} note="Savings as a share of the highest price" />
      </section>

      <section className="panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.3fr]" aria-label="Filters">
        <div>
          <label className="label" htmlFor="price-q">Search</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" aria-hidden />
            <input id="price-q" className="field pl-9" placeholder="Product name" value={query} onChange={(e) => change(setQuery)(e.target.value)} />
          </div>
        </div>
        {select("price-brand", "Brand", brand, setBrand, unique(comparisons.map((c) => c.group.brand)))}
        {select("price-category", "Category", category, setCategory, unique(comparisons.map((c) => c.group.category)))}
        <div>
          <label className="label" htmlFor="price-sort">Sort by</label>
          <select id="price-sort" className="field" value={sort} onChange={(e) => change(setSort)(e.target.value as Sort)}>
            {(Object.keys(SORTS) as Sort[]).map((k) => <option key={k} value={k}>{SORTS[k][0]}</option>)}
          </select>
        </div>
      </section>

      {filtered.length === 0 && (
        <p className="panel p-10 text-center text-sm text-slate-600">
          {comparisons.length === 0 ? "No product in this file has more than one listing, so there are no prices to compare." : "No products match these filters."}
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {filtered.slice(page * PAGE, (page + 1) * PAGE).map((c) => <Card key={c.group.id} comparison={c} />)}
      </div>

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>{filtered.length} of {comparisons.length} products</span>
          <div className="flex items-center gap-3">
            <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="tabular-nums">Page {page + 1} of {pages}</span>
            <button className="btn" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}
    </>
  );
}

function Card({ comparison: c }: { comparison: Comparison }) {
  const g = c.group;
  const specs = variant(g);
  return (
    <article className="panel" aria-label={`${g.id} ${g.title}`}>
      <div className="flex items-start justify-between gap-4 p-4">
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-900">{g.title}</h2>
          {specs && <p className="text-sm text-slate-600">{specs}</p>}
          <p className="mt-1 text-sm text-slate-600">{g.id}, {g.brand}, {g.category}</p>
          <p className="text-sm text-slate-600">{g.count} listings, {c.sellers} {c.sellers === 1 ? "seller" : "sellers"}, confidence {score(g.confidence)}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm text-slate-600">Potential savings</p>
          <p className="text-xl font-semibold tabular-nums text-slate-900">{amount(c.savings)}</p>
          <p className="text-sm tabular-nums text-slate-600">{percent(c.savingsPercent)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-3 border-y border-slate-200 bg-slate-50 text-sm">
        {([["Lowest", c.lowest], ["Average", c.average], ["Highest", c.highest]] as const).map(([k, v]) => (
          <div key={k} className="px-4 py-2.5"><dt className="text-slate-600">{k}</dt><dd className="font-medium tabular-nums text-slate-900">{amount(v)}</dd></div>
        ))}
      </dl>
      <ul className="divide-y divide-slate-100 px-4">
        {c.listings.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0">{m.seller || "Unknown seller"} <span className="text-slate-500">{m.id}</span></span>
            <span className="flex shrink-0 items-center gap-2 tabular-nums">
              {c.priced > 1 && m.price === c.lowest && <span className="rounded bg-emerald-700 px-1.5 py-0.5 text-xs font-medium text-white">Best Price</span>}
              <span className={isUsablePrice(m.price) ? "font-medium text-slate-900" : "text-slate-500"}>{isUsablePrice(m.price) ? rupees(m.price) : "No valid price"}</span>
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
