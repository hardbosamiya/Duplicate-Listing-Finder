import type { AnalyzeResponse } from "@/lib/types";
import { rounded, score } from "./format";
import { MetricCard } from "./metric-card";

function Bars({ title, note, rows }: { title: string; note: string; rows: { name: string; count: number }[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <section className="panel p-4">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <p className="text-sm text-slate-600">{note}</p>
      <ul className="mt-4 space-y-2">
        {rows.map((r) => (
          <li key={r.name} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3 text-sm">
            <span className="truncate" title={r.name}>{r.name}</span>
            <span className="h-3 bg-slate-100"><span className="block h-full bg-indigo-600" style={{ width: `${(r.count / max) * 100}%` }} /></span>
            <span className="text-right tabular-nums">{r.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Overview({ result, onInspect }: { result: AnalyzeResponse; onInspect: (a: string, b: string) => void }) {
  const { summary: s, validation: v, groups, ambiguous } = result;
  const conf = groups.flatMap((g) => (g.confidence === null ? [] : [rounded(g.confidence)]));
  const bucket = (lo: number, hi: number) => conf.filter((c) => c >= lo && c < hi).length;
  return (
    <>
      <section aria-label="Results" className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 lg:grid-cols-4">
        <MetricCard label="Total listings" value={s.totalListings} />
        <MetricCard label="Distinct products" value={s.distinctProducts} />
        <MetricCard label="Duplicate groups" value={s.duplicateGroups} note="Products with two or more listings" />
        <MetricCard label="Singleton groups" value={s.singletonGroups} note="Products with one listing" />
        <MetricCard label="Listings in duplicate groups" value={s.listingsInDuplicateGroups} />
        <MetricCard label="Redundant listings" value={s.redundantListings} note="Total listings minus distinct products" />
        <MetricCard label="Average confidence" value={score(s.averageConfidence)} note={`Similarity score, not a probability. Lowest ${score(s.minimumConfidence)}`} />
        <MetricCard label="Processing time" value={`${s.processingMs} ms`} note={`${s.candidatePairs.toLocaleString("en-IN")} pairs compared`} />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Bars title="Listings by category" note="As entered by sellers" rows={v.categories.slice(0, 12)} />
        <Bars title="Group confidence" note="Duplicate groups by score" rows={[
          { name: "0.95 and above", count: bucket(0.95, 2) },
          { name: "0.90 to 0.95", count: bucket(0.9, 0.95) },
          { name: "0.85 to 0.90", count: bucket(0.85, 0.9) },
          { name: "Below 0.85", count: bucket(0, 0.85) },
        ]} />
      </div>

      <section className="panel p-4">
        <h2 className="font-semibold text-slate-900">Needs review ({s.ambiguousMatches})</h2>
        <p className="text-sm text-slate-600">Similar products kept apart because the listings do not settle the question.</p>
        {ambiguous.length === 0 ? <p className="mt-3 text-sm">Nothing to review.</p> : (
          <ul className="mt-3 divide-y divide-slate-200">
            {ambiguous.slice(0, 20).map((x) => (
              <li key={`${x.pair.a}|${x.pair.b}`} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1 basis-80">
                  <p className="text-slate-900">{x.titleA} <span className="text-slate-500">({x.groupA})</span></p>
                  <p className="text-slate-900">{x.titleB} <span className="text-slate-500">({x.groupB})</span></p>
                  <p className="mt-1 text-slate-600">{x.pair.explanation}</p>
                </div>
                <span className="tabular-nums">Score {score(x.pair.final)}</span>
                <button className="btn" onClick={() => onInspect(x.pair.a, x.pair.b)}>Compare</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel p-4">
        <h2 className="font-semibold text-slate-900">Dataset validation</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
          {([["Rows read", v.totalRows], ["Valid listings", v.validRows], ["Excluded rows", v.excludedRows], ["Without details", v.missingDetails], ["Brands", v.brands.length]] as const).map(([k, n]) => (
            <div key={k}><dt className="text-slate-600">{k}</dt><dd className="font-medium tabular-nums text-slate-900">{n}</dd></div>
          ))}
        </dl>
        {v.issues.length === 0 ? <p className="mt-3 text-sm">No problems found in the file.</p> : (
          <details className="mt-3 text-sm" open>
            <summary className="font-medium">{v.issues.length} issues found</summary>
            <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
              {v.issues.slice(0, 200).map((i, n) => (
                <li key={n} className={i.severity === "error" ? "text-red-800" : "text-amber-800"}>Row {i.row}{i.id && ` (${i.id})`}: {i.message}</li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </>
  );
}
