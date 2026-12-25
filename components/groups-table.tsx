import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { ProductGroup } from "@/lib/types";
import { rounded, rupees, score, variant } from "./format";

const PAGE = 20;

const unique = (xs: string[]) => [...new Set(xs)].sort();

export function GroupsTable({ groups, onOpen }: { groups: ProductGroup[]; onOpen: (g: ProductGroup) => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [confidence, setConfidence] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const [lo, hi] = confidence ? confidence.split("-").map(Number) : [0, 2];
    return groups.filter((g) => {
      if (category && g.category !== category) return false;
      if (brand && g.brand !== brand) return false;
      if (duplicatesOnly && g.count < 2) return false;
      if (confidence && (g.confidence === null || rounded(g.confidence) < lo || rounded(g.confidence) >= hi)) return false;
      const text = `${g.id} ${g.brand} ${g.members.map((m) => `${m.id} ${m.title}`).join(" ")}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [groups, query, category, brand, confidence, duplicatesOnly]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, (page + 1) * PAGE);
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0); };
  const select = (id: string, label: string, value: string, set: (v: string) => void, options: [string, string][]) => (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} onChange={(e) => change(set)(e.target.value)}>
        <option value="">All</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );

  return (
    <section className="panel" aria-label="Product groups">
      <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <div>
          <label className="label" htmlFor="q">Search</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" aria-hidden />
            <input id="q" className="field pl-9" placeholder="Product name or listing ID" value={query} onChange={(e) => change(setQuery)(e.target.value)} />
          </div>
        </div>
        {select("category", "Category", category, setCategory, unique(groups.map((g) => g.category)).map((c) => [c, c]))}
        {select("brand", "Brand", brand, setBrand, unique(groups.map((g) => g.brand)).map((b) => [b, b]))}
        {select("confidence", "Confidence", confidence, setConfidence, [["0.95-2", "0.95 and above"], ["0.9-0.95", "0.90 to 0.95"], ["0-0.9", "Below 0.90"]])}
        <label className="flex items-center gap-2 self-end py-2 text-sm">
          <input type="checkbox" className="size-4 accent-indigo-700" checked={duplicatesOnly} onChange={(e) => change(setDuplicatesOnly)(e.target.checked)} />
          Duplicates only
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[58rem] text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {["Group", "Product", "Brand", "Category"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
              {["Listings", "Confidence", "Lowest", "Highest"].map((h) => <th key={h} className="px-4 py-2.5 text-right font-medium">{h}</th>)}
              <th className="px-4 py-2.5"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((g) => (
              <tr key={g.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 tabular-nums">{g.id}</td>
                <td className="max-w-md px-4 py-2.5 text-slate-900">{g.title}<span className="block text-slate-600">{variant(g)}</span></td>
                <td className="px-4 py-2.5">{g.brand}</td>
                <td className="px-4 py-2.5">{g.category}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{g.count}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{score(g.confidence)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{rupees(g.minPrice)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{rupees(g.maxPrice)}</td>
                <td className="px-4 py-2.5 text-right">
                  <button className="whitespace-nowrap font-medium text-indigo-700 hover:underline" aria-label={`View details of ${g.id}`} onClick={() => onOpen(g)}>View details</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-10 text-center text-sm text-slate-600">No groups match these filters.</p>}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm">
        <span>{filtered.length} of {groups.length} groups</span>
        <div className="flex items-center gap-3">
          <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="tabular-nums">Page {page + 1} of {pages}</span>
          <button className="btn" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
    </section>
  );
}
