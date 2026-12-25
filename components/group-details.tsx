import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { ATTRIBUTE_LABELS } from "@/lib/attributes";
import type { AttributeKey, ProductGroup } from "@/lib/types";
import { rupees, score } from "./format";

export function GroupDetails({ group, onClose, onInspect }: {
  group: ProductGroup; onClose: () => void; onInspect: (a: string, b: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const members = [...group.members].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  const { minPrice: min, maxPrice: max } = group;
  const saving = min !== null && max !== null ? max - min : 0;
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()} aria-labelledby="group-title"
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-3xl overflow-y-auto bg-white text-slate-800">
      <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-slate-200 bg-white p-5">
        <div>
          <p className="text-sm text-slate-600">{group.id}, {group.brand}, {group.category}</p>
          <h2 id="group-title" className="mt-1 text-lg font-semibold text-slate-900">{group.title}</h2>
        </div>
        <button className="btn px-2" aria-label="Close" onClick={() => ref.current?.close()}><X size={18} aria-hidden /></button>
      </div>
      <div className="space-y-6 p-5">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          {[["Listings", group.count], ["Confidence", group.confidence === null ? "Not applicable" : score(group.confidence)], ["Lowest price", rupees(min)], ["Possible saving", saving ? rupees(saving) : "None"]].map(([k, v]) => (
            <div key={k}><dt className="text-slate-600">{k}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{v}</dd></div>
          ))}
        </dl>
        <section>
          <h3 className="font-semibold text-slate-900">Why these are grouped</h3>
          <p className="mt-1 text-sm">{group.explanation}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 text-sm sm:grid-cols-3">
            {(Object.entries(group.attributes) as [AttributeKey, string][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2 border-b border-slate-100 py-1.5"><dt className="text-slate-600">{ATTRIBUTE_LABELS[k]}</dt><dd className="text-right font-medium">{v}</dd></div>
            ))}
          </dl>
        </section>
        <section>
          <h3 className="font-semibold text-slate-900">Listings, cheapest first</h3>
          <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
            {members.map((m) => (
              <li key={m.id} className="py-4 text-sm">
                <div className="flex justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{m.title}</p>
                    <p className="mt-0.5 text-slate-600">{m.id}, sold by {m.seller || "unknown seller"}</p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-semibold text-slate-900">{rupees(m.price)}</p>
                    {group.count > 1 && m.price !== null && min !== null && (
                      <p className={m.price === min ? "font-medium text-emerald-700" : "text-slate-600"}>{m.price === min ? "Lowest" : `+${rupees(m.price - min)}`}</p>
                    )}
                  </div>
                </div>
                <dl className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-[8rem_1fr]">
                  <dt className="text-slate-600">Original details</dt><dd>{m.details || "None given"}</dd>
                  <dt className="text-slate-600">Normalized title</dt><dd className="break-words">{m.normalizedTitle}</dd>
                  <dt className="text-slate-600">Match confidence</dt><dd>{m.confidence === null ? "Not applicable" : score(m.confidence)}</dd>
                  {m.contradictions.length > 0 && <><dt className="text-amber-800">Check listing</dt><dd className="text-amber-800">{m.contradictions.join("; ")}</dd></>}
                </dl>
              </li>
            ))}
          </ul>
        </section>
        {members.length > 1 && <button className="btn" onClick={() => onInspect(members[0].id, members[members.length - 1].id)}>Compare cheapest and most expensive</button>}
      </div>
    </dialog>
  );
}
