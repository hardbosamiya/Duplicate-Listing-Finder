import { useMemo, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { CONFIG } from "@/lib/config";
import { PairScorer } from "@/lib/similarity";
import type { ProductGroup } from "@/lib/types";
import { rupees, score } from "./format";

const DECISIONS = {
  match: ["Same product", "text-emerald-800 bg-emerald-50 border-emerald-200"],
  review: ["Needs review", "text-amber-800 bg-amber-50 border-amber-200"],
  different: ["Different products", "text-red-800 bg-red-50 border-red-200"],
} as const;

export function MatchInspector({ groups, initial }: { groups: ProductGroup[]; initial: [string, string] | null }) {
  // The same PairScorer the API uses, rebuilt over the same listings so the TF-IDF weights are identical.
  const { listings, scorer, index, groupOf } = useMemo(() => {
    const listings = groups.flatMap((g) => g.members).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
    return {
      listings,
      scorer: new PairScorer(listings),
      index: new Map(listings.map((l, i) => [l.id, i])),
      groupOf: new Map(groups.flatMap((g) => g.members.map((m) => [m.id, g.id] as const))),
    };
  }, [groups]);

  const [a, setA] = useState(initial?.[0] ?? listings[0].id);
  const [b, setB] = useState(initial?.[1] ?? (listings[1] ?? listings[0]).id);
  const [i, j] = [index.get(a) ?? 0, index.get(b) ?? 0];
  const r = useMemo(() => scorer.compare(i, j), [scorer, i, j]);
  const [label, tone] = DECISIONS[r.decision];
  const sameGroup = groupOf.get(a) === groupOf.get(b);
  const tw = CONFIG.textWeights;
  const fw = CONFIG.finalWeights;

  const picker = (id: string, name: string, value: string, set: (v: string) => void, at: number) => {
    const l = listings[at];
    return (
      <div className="min-w-0">
        <label className="label" htmlFor={id}>{name}</label>
        <select id={id} className="field" value={value} onChange={(e) => set(e.target.value)}>
          {listings.map((x) => <option key={x.id} value={x.id}>{x.id}: {x.title}</option>)}
        </select>
        <dl className="mt-3 space-y-2 text-sm">
          <div><dt className="text-slate-600">Original title</dt><dd className="font-medium text-slate-900">{l.title}</dd></div>
          <div><dt className="text-slate-600">Details</dt><dd>{l.details || "None given"}</dd></div>
          <div><dt className="text-slate-600">Normalized title</dt><dd className="break-words">{l.normalizedTitle}</dd></div>
          <div><dt className="text-slate-600">Price and group</dt><dd>{rupees(l.price)}, {groupOf.get(l.id)}</dd></div>
        </dl>
      </div>
    );
  };
  const bar = (name: string, value: number, weight: string, strong = false) => (
    <li className={`grid grid-cols-[1fr_auto] gap-x-3 text-sm sm:grid-cols-[14rem_1fr_3rem] sm:items-center ${strong ? "font-semibold text-slate-900" : ""}`}>
      <span>{name} <span className="font-normal text-slate-500">{weight}</span></span>
      <span className="order-last col-span-2 h-2.5 bg-slate-100 sm:order-none sm:col-span-1"><span className={`block h-full ${strong ? "bg-slate-800" : "bg-indigo-600"}`} style={{ width: `${value * 100}%` }} /></span>
      <span className="text-right tabular-nums">{score(value)}</span>
    </li>
  );
  const list = (title: string, items: string[], none: string) => (
    <div><h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {items.length ? <ul className="mt-1 space-y-1 text-sm">{items.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="mt-1 text-sm text-slate-500">{none}</p>}
    </div>
  );

  return (
    <section className="panel divide-y divide-slate-200" aria-label="Match inspector">
      <div className="grid items-start gap-4 p-4 md:grid-cols-[1fr_auto_1fr]">
        {picker("listing-a", "First listing", a, setA, i)}
        <button className="btn md:mt-5" aria-label="Swap listings" onClick={() => { setA(b); setB(a); }}><ArrowLeftRight size={16} aria-hidden /></button>
        {picker("listing-b", "Second listing", b, setB, j)}
      </div>
      {a === b ? <p className="p-6 text-sm">Choose two different listings to compare.</p> : (
        <>
          <div className="p-4" aria-live="polite">
            <div className={`rounded-md border p-3 ${tone}`}>
              <p className="font-semibold">{label}</p>
              <p className="mt-0.5 text-sm">{r.explanation}</p>
              <p className="mt-0.5 text-sm">
                {sameGroup ? `Both are in ${groupOf.get(a)}.` : "They are in different groups."}
                {sameGroup && r.decision === "review" && " It was the only product that could fit the incomplete listing."}
              </p>
            </div>
          </div>
          <ul className="space-y-2.5 p-4">
            {bar("Word TF-IDF cosine", r.word, `× ${tw.word}`)}
            {bar("Character TF-IDF cosine", r.char, `× ${tw.char}`)}
            {bar("Fuzzy token similarity", r.fuzzy, `× ${tw.fuzzy}`)}
            {bar("Text similarity", r.text, `× ${fw.text}`, true)}
            {bar("Attribute agreement", r.attribute, `× ${fw.attribute}`)}
            {bar("Model agreement", r.model, `× ${fw.model}`)}
            {bar("Final score", r.final, `match at ${CONFIG.matchThreshold}`, true)}
          </ul>
          <div className="grid gap-5 p-4 md:grid-cols-3">
            {list("Matching attributes", r.matching, "None")}
            {list("Conflicting attributes", r.conflicts, "None")}
            {list("Not confirmed", r.missing, "Nothing missing")}
          </div>
        </>
      )}
    </section>
  );
}
