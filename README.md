# Duplicate Listing Finder

**Intelligent Product Matching and Deduplication**

**Live demo: [duplicate-listing-finder.vercel.app](https://duplicate-listing-finder.vercel.app/)**

The demo opens with a small synthetic dataset. Select **Upload CSV** to analyze your own file, such as [`samples/test-listings.csv`](samples/test-listings.csv).

Many sellers list the same product, each with their own title. This service reads the listings, groups the ones that are the same product, and reports how many distinct products it found and how sure it is.

| Result on the supplied 500 listings | |
|---|---|
| Listings processed | 500 |
| Distinct products | **170** |
| Groups with more than one listing | **128** (458 listings) |
| Products with a single listing | 42 |
| Redundant listings (500 − 170) | 330 |
| Group confidence, average / lowest | **0.98 / 0.85** (similarity score, not a probability) |
| Pairs left for human review | 2 |
| Matching time | about 0.2 s |

The required output is [`outputs/groups.csv`](outputs/groups.csv).

**There are no ground-truth labels, so accuracy, precision and recall are not known.** [Validation](#validation) describes what was checked instead.

## Quick start

Needs Node.js 22 or later. There are no API keys, databases or environment variables.

```bash
npm install
npm run generate:results   # reads data/listings.csv, writes outputs/
npm run dev                # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Vitest suite, including the full 500-listing run |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm run build`, `npm start` | Production build and server |
| `npm run audit:results` | Prints groups, weak spots and near misses for manual review |

## The problem

Two mistakes are equally bad: merging different products, and missing a duplicate. Text similarity alone makes the first mistake constantly:

| Pair | Text similarity | Correct answer |
|---|---|---|
| `Nexa Note 11 …` and `Nexa Note 11 Pro …` | 0.96 | Different |
| One bedsheet set and a pack of 2 | 0.96 | Different |
| `Z5s … Sky Blue` and `Z5s … Light Blue` | 0.70 | Same |

So similarity only *proposes* matches. Structured attributes get a veto.

## Features

- Upload a CSV, or analyze the bundled dataset or a synthetic demo.
- Overview with counts, confidence distribution, data validation and a review queue.
- Searchable, filterable product groups with price comparison and an explanation for each group.
- Price Comparison: every product with two or more listings, sellers sorted cheapest first, with potential savings. See [Price comparison](#price-comparison).
- Match Inspector: compare any two listings using the same scoring code as the grouping.
- `groups.csv` download.

## Stack and structure

One Next.js (App Router) and TypeScript application with React, Tailwind CSS, Lucide icons, PapaParse and Vitest. The matching engine in `lib/` does not depend on the UI; the API, the command-line script and the inspector all use it.

```
app/            page, POST /api/analyze, GET /api/dataset
components/     dashboard, groups table, group details, price comparison, match inspector, methodology
lib/
  csv.ts            parsing, validation, export
  preprocessing.ts  normalisation, typo rules, character n-grams, brand map
  attributes.ts     attribute and model extraction
  tfidf.ts          sparse TF-IDF and cosine similarity
  similarity.ts     fuzzy score, attribute and model comparison, final decision
  grouping.ts       complete-linkage grouping
  matcher.ts        the pipeline
  pricing.ts        price comparison and savings
  config.ts         every weight and threshold
scripts/        generate-results.ts, audit.ts
tests/          text, matching, pricing, CSV and API, full dataset
```

`POST /api/analyze` accepts multipart form data (`file`), JSON (`{"csv": "..."}`) or raw `text/csv`. Nothing is stored on the server. Limits are 4 MB and 3,000 listings per file.

## Dataset

500 rows with `id, seller, brand, category, title, details, price`. There are 13 brands and 9 categories. 377 rows have no `details`, no IDs repeat, and no prices are missing. Rows without an ID or title, and repeated IDs, are excluded and reported. Other problems are kept and flagged.

## How matching works

```
CSV → validate → normalise → extract attributes → TF-IDF → score pairs → check conflicts → group → export
```

### 1. Normalisation

Lowercase, Unicode NFKC, punctuation removed, units unified (`128 GB` → `128gb`, `9 Watt` → `9w`) and marketing phrases removed (`Best Price`, `asli product, sealed`, `Bill + Warranty`). The original title is always kept for display. Typos are deliberately left in the similarity text, so the scores reflect how alike the listings really are.

### 2. Attribute extraction

Title and details are both read. Extracted attributes are product type, condition, pack quantity, network, RAM, storage, battery, wattage, volume, shoe size, dial size, bed size, screen size, included items, audience and colour.

**Whatever is left of the title is the model**, for example `note 11 pro` or `powergo slim`. There is no list of known models, so new ones work without code changes. One typo is tolerated in words of five or more letters, and never in a token that contains a digit.

### 3. Candidate pairs

Only listings with the same brand and product type are compared: 12,804 pairs instead of 124,750.

### 4. Text similarity

- **Word TF-IDF with cosine similarity.** Rare words such as a model name count for more than common ones such as `smartphone`. Word order does not matter.
- **Character trigram TF-IDF with cosine similarity.** `Smartphoen` still shares most of its fragments with `Smartphone`.
- **Fuzzy token similarity.** Tokens are paired by edit distance, where a swap of adjacent letters is one edit. Tokens with digits must be equal.

### 5. Final score and decision

```
text  = 0.30 × word + 0.40 × character + 0.30 × fuzzy
final = 0.50 × text + 0.25 × attribute agreement + 0.25 × model agreement
```

| Decision | Rule |
|---|---|
| Different | Any model or attribute conflict, whatever the score |
| Match | No conflict, no variant attribute missing, text ≥ 0.40, final ≥ 0.75 |
| Review | No conflict, but evidence is incomplete, and final ≥ 0.65 |

The weights and thresholds are hand-set and were checked against this dataset. They are not learned. On this data every accepted pair scores 0.85 or more, so the 0.75 threshold is not finely balanced. The attribute rules do most of the work.

### 6. Grouping

Complete linkage: pairs are visited strongest first, and two groups merge only if **every** pair across them is a match. If A matches B and B matches C, but A conflicts with C, the three are never merged. The output is deterministic, and group IDs follow the order in which products first appear.

A listing that leaves out a specification joins a product only if exactly one product could fit it. Otherwise it stays separate and goes to review.

### 7. Confidence

`group confidence = 0.5 × average pair score + 0.5 × weakest pair score`

One doubtful member therefore lowers the whole group. A score of 1.00 means the normalised text and attributes are identical. It does not mean 100% certainty. Single listings have no confidence value.

## Price comparison

The Price Comparison tab uses the groups the matcher already produced. It does not affect matching or `groups.csv`.

```
potential savings  = highest price - lowest price
savings percentage = potential savings / highest price x 100
```

Missing, invalid and zero prices are shown as "No valid price" and left out of every calculation. Savings need at least two valid prices. The averages on the summary cards are per product, so a product with many listings does not count more than others.

## What counts as the same product

The brief leaves this open, so these are my decisions:

| Decision | Reason |
|---|---|
| Different colours are different products | A buyer chooses a colour. |
| `Midnight Black` = `Black`, `Ocean Blue` = `Blue`, `Sky Blue` = `Light Blue`, `Mint Green` = `Green`, `Rose Gold` = `Pink Gold`, `Matte Black` = `Black` | Within each model both names appear with the same specs and prices. This is an assumption. |
| Renewed and new are different products | Renewed units cost roughly 30% less here. `Renewed`, `Refurbished` and `Certified Renewed` are treated as one condition. |
| A pack of 2 is a different product from one unit | Prices are not comparable. No mention of a pack means one unit. |
| `QuickBoil Steel` and `QuickBoil` are kept apart and flagged | `Steel` may be a model or just a description. The data does not settle it. |
| Seller and price are never used for matching | The same product is sold by many sellers at different prices. |

## Validation

- **Tests:** 70 pass. They cover prices, typos, word order, formats, every conflict type, missing data, transitive conflicts, determinism, CSV output and the API.
- **Output:** 500 rows, two columns, every ID exactly once, no blanks.
- **No conflicts in groups:** a test asserts that every group has one model and one value for each attribute. This uses the engine's own extraction, so it cannot catch an attribute the engine fails to read.
- **Attribute coverage:** the audit counts how often each attribute is found per product type. This exposed a real bug during development. Bed size was missed when it appeared only in `details`, so King and Double sheets were merged. It is fixed and has a regression test.
- **Price as an independent check:** price is not used for matching, so it can test the result. In every group the highest price is less than 1.35 times the lowest.
- **Near misses:** pairs with high text similarity that were rejected were reviewed. Each was rejected for a real difference such as Pro, colour, size or pack.

## Known limitations

- No labelled data, so real precision and recall are unmeasured.
- Product types, colours and marketing phrases are word lists based on this dataset. An unknown product type still works, but its words count as part of the model, so matching becomes more cautious.
- Two brands spelled one letter apart are treated as one only when one spelling is at least three times as common.
- Colour synonyms are global, so a brand that sells both `Black` and `Midnight Black` as separate colours would be merged wrongly.
- Everything runs in memory and is limited to 3,000 listings per file.

## Design note: 20 million listings, 100,000 new every day

This is a proposed production design. It is not implemented in this prototype.

- **Ingest asynchronously.** New and edited listings go onto a queue. Workers normalise the text, extract attributes and store the result with a version number, so rules can be improved and replayed without asking sellers for anything.
- **Find candidates, never compare all pairs.** Block on brand, product type and model, then use approximate nearest-neighbour search on text vectors to catch listings with a wrong brand or category. Each new listing is compared with perhaps 50 to 100 candidates, or about 10 million comparisons a day instead of trillions.
- **Shard the index and store groups separately.** Partition the search index by category and brand, splitting very large brands further. Keep listings, groups and a membership history in a database, with TF-IDF statistics refreshed on a schedule rather than on every insert.
- **Update groups incrementally.** Compare a new listing with a few representatives per group, then apply the same conflict checks before it joins. Merge or split existing groups only through a logged, reversible step, and keep group IDs stable because product pages depend on them.
- **Measure quality continuously.** Label a random sample plus borderline pairs, and track precision, recall, false merges and missed duplicates per category. Send uncertain pairs to human reviewers, use their answers to calibrate confidence and tune thresholds, and block releases that make results worse.
- **Scale out and fail safely.** 100,000 a day averages just over one listing a second, so stateless workers can process it in small batches with room for spikes. The one-time 20 million backfill is the heavy job. Use idempotent writes, retries, a dead-letter queue, and alerts on queue delay, error rate and sudden changes in group size.

## Deploying to Vercel

The app is a single Next.js project with no configuration to set.

```bash
npm i -g vercel@latest
vercel login
vercel          # preview
vercel --prod   # production
```

Or push the repository to GitHub and import it at vercel.com/new. Next.js is detected automatically.

### Publishing the dataset

`data/listings.csv` and `outputs/detailed_results.csv` are excluded by `.gitignore` and `.vercelignore`, because the brief does not say whether the data may be made public. Without the file, the deployed app offers the synthetic demo and CSV upload, and the dataset tests are skipped.

If you have permission to publish it, remove those two lines from both files. The "Assessment dataset" option then appears by itself.
