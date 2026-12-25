import { CONFIG } from "@/lib/config";

const { textWeights: tw, finalWeights: fw } = CONFIG;
const STEPS: [string, string][] = [
  ["Raw CSV", "Seven columns, one row per listing."],
  ["Data validation", "Checks columns, IDs, titles and prices. Problems are reported, never hidden."],
  ["Text normalization", "Unifies case, units and symbols. Removes phrases such as Best Price."],
  ["Attribute extraction", "Reads model, memory, size, colour, pack and condition from title and details."],
  ["TF-IDF vectorization", "Weights words and three-letter fragments by how rare they are."],
  ["Similarity scoring", "Blends word, character and fuzzy similarity with attribute agreement."],
  ["Compatibility validation", "Any conflicting attribute vetoes the pair, whatever its score."],
  ["Product grouping", "Merges two groups only if every pair across them matches."],
  ["Results export", "One id,group_id row for every listing."],
];
const NOTES: [string, string][] = [
  ["Why TF-IDF", "Words that appear in many listings, such as smartphone, say little about identity. Rare words, such as a model name, say a lot. TF-IDF gives each word a weight that reflects this."],
  ["Why character n-grams", "Smartphoen and Smartphone are different words but share most of their three-letter fragments, so character similarity survives spelling mistakes."],
  ["Why cosine similarity is not enough", "Nexa P7 and Nexa P7 Pro have nearly identical text but are different phones. A text score cannot tell a harmless extra word from one that changes the product."],
  ["How conflicts prevent wrong merges", "Model, memory, size, capacity, wattage, colour, condition and pack quantity are compared directly. One clear disagreement blocks the merge. A missing value only sends the pair to review."],
  ["How confidence is calculated", "Group confidence is half the average pair score plus half the weakest pair score. It measures how alike the listings are. It is not a calibrated probability, and single listings have none."],
  ["How it would scale", "At 20 million listings, blocking and nearest-neighbour search would fetch a few candidates per new listing, and the same checks would run on those only. This is a proposed design. The prototype runs in memory."],
];

export function Methodology() {
  return (
    <>
      <section className="panel p-5">
        <h2 className="font-semibold text-slate-900">Matching pipeline</h2>
        <ol className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map(([name, text], i) => (
            <li key={name} className="flex gap-3 text-sm">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-indigo-700 text-xs font-semibold text-white">{i + 1}</span>
              <div><p className="font-medium text-slate-900">{name}</p><p className="mt-0.5 text-slate-600">{text}</p></div>
            </li>
          ))}
        </ol>
      </section>
      <section className="panel p-5">
        <h2 className="font-semibold text-slate-900">Scoring formula</h2>
        <div className="mt-3 space-y-1 overflow-x-auto bg-slate-50 p-3 font-mono text-sm">
          <p>text = {tw.word} × word + {tw.char} × character + {tw.fuzzy} × fuzzy</p>
          <p>final = {fw.text} × text + {fw.attribute} × attributes + {fw.model} × model</p>
        </div>
        <p className="mt-3 text-sm">A pair matches when nothing conflicts, no variant attribute is missing, text is at least {CONFIG.minTextScore} and final is at least {CONFIG.matchThreshold}. Pairs without a conflict that score at least {CONFIG.reviewThreshold} go to review.</p>
      </section>
      <section className="panel grid gap-x-8 gap-y-6 p-5 md:grid-cols-2">
        {NOTES.map(([title, text]) => (
          <div key={title}><h2 className="font-semibold text-slate-900">{title}</h2><p className="mt-1 text-sm leading-relaxed">{text}</p></div>
        ))}
      </section>
    </>
  );
}
