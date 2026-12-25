"use client";

import { useState } from "react";
import { AlertCircle, Copy, Download, Loader2, Play } from "lucide-react";
import { DEMO_CSV } from "@/lib/demo";
import type { AnalyzeResponse, ProductGroup } from "@/lib/types";
import { DatasetPicker, type Source } from "./dataset-upload";
import { download } from "./format";
import { GroupDetails } from "./group-details";
import { GroupsTable } from "./groups-table";
import { MatchInspector } from "./match-inspector";
import { Methodology } from "./methodology";
import { Overview } from "./overview";
import { PriceComparison } from "./price-comparison";

const TABS = ["Overview", "Product Groups", "Price Comparison", "Match Inspector", "Methodology"] as const;
type Tab = (typeof TABS)[number];

export function Dashboard({ hasAssessmentData }: { hasAssessmentData: boolean }) {
  const [tab, setTab] = useState<Tab>("Overview");
  const [source, setSource] = useState<Source>(
    hasAssessmentData ? { kind: "assessment", name: "Assessment dataset" } : { kind: "demo", name: "Synthetic demo data" },
  );
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [analyzed, setAnalyzed] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openGroup, setOpenGroup] = useState<ProductGroup | null>(null);
  const [pair, setPair] = useState<[string, string] | null>(null);

  async function analyze() {
    setLoading(true);
    setError("");
    try {
      let csv: Blob;
      if (source.kind === "upload") csv = source.file;
      else if (source.kind === "demo") csv = new Blob([DEMO_CSV]);
      else {
        const data = await fetch("/api/dataset");
        if (!data.ok) throw new Error("The assessment dataset is not available here. Upload a CSV instead.");
        csv = await data.blob();
      }
      const form = new FormData();
      form.append("file", csv, "listings.csv");
      const response = await fetch("/api/analyze", { method: "POST", body: form });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body) throw new Error(body?.error ?? `The server returned an error (${response.status}).`);
      setResult(body);
      setAnalyzed(source.name);
      setPair(null);
    } catch (e) {
      setError(e instanceof TypeError ? "Could not reach the server. Check your connection and try again." : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function inspect(a: string, b: string) {
    setOpenGroup(null);
    setPair([a, b]);
    setTab("Match Inspector");
  }

  const empty = (
    <div className="panel px-6 py-16 text-center">
      <p className="font-medium text-slate-900">No results yet</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">Choose a dataset above, then select Analyze listings to group matching products.</p>
    </div>
  );

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center gap-3 py-4">
            <span className="grid size-9 place-items-center rounded-md bg-slate-900 text-white"><Copy size={18} aria-hidden /></span>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Duplicate Listing Finder</h1>
              <p className="text-sm text-slate-600">Intelligent Product Matching and Deduplication</p>
            </div>
          </div>
          <nav className="-mb-px flex gap-6 overflow-x-auto" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? "page" : undefined}
                className={`whitespace-nowrap border-b-2 py-2.5 text-sm font-medium ${tab === t ? "border-indigo-700 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
                {t}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {tab !== "Methodology" && (
          <section className="panel flex flex-wrap items-center justify-between gap-4 p-4" aria-label="Dataset">
            <DatasetPicker source={source} hasAssessmentData={hasAssessmentData} disabled={loading} onChange={(s) => { setSource(s); setError(""); }} />
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={analyze} disabled={loading}>
                {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Play size={16} aria-hidden />}
                {loading ? "Analyzing" : "Analyze listings"}
              </button>
              <button className="btn" disabled={!result || loading} onClick={() => result && download("groups.csv", result.groupsCsv)}>
                <Download size={16} aria-hidden /> Download groups.csv
              </button>
            </div>
            <p className="w-full text-sm text-slate-600" role="status">
              {loading ? `Matching listings in ${source.name}` : result ? `Showing results for ${analyzed}. Processed in ${result.summary.processingMs} ms.` : "Ready to analyze."}
            </p>
          </section>
        )}
        {error && tab !== "Methodology" && (
          <div role="alert" className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle size={18} className="shrink-0" aria-hidden /> {error}
          </div>
        )}

        {tab === "Overview" && (result ? <Overview result={result} onInspect={inspect} /> : empty)}
        {tab === "Product Groups" && (result ? <GroupsTable key={result.groupsCsv} groups={result.groups} onOpen={setOpenGroup} /> : empty)}
        {tab === "Price Comparison" && (result ? <PriceComparison key={result.groupsCsv} groups={result.groups} /> : empty)}
        {tab === "Match Inspector" && (result
          ? <MatchInspector key={`${result.groupsCsv.length}-${pair?.join()}`} groups={result.groups} initial={pair} />
          : empty)}
        {tab === "Methodology" && <Methodology />}
      </main>
      {openGroup && <GroupDetails group={openGroup} onClose={() => setOpenGroup(null)} onInspect={inspect} />}
    </>
  );
}
