/** Sparse, L2-normalised TF-IDF vector. */
export type SparseVector = Map<string, number>;

export class TfidfVectorizer {
  private readonly documentFrequency = new Map<string, number>();
  private readonly documentCount: number;

  constructor(documents: string[][]) {
    this.documentCount = documents.length;
    for (const doc of documents) {
      for (const term of new Set(doc)) {
        this.documentFrequency.set(term, (this.documentFrequency.get(term) ?? 0) + 1);
      }
    }
  }

  /** Smoothed IDF: finite and positive even for unseen or universal terms. */
  idf(term: string): number {
    return Math.log((1 + this.documentCount) / (1 + (this.documentFrequency.get(term) ?? 0))) + 1;
  }

  transform(document: string[]): SparseVector {
    const counts: SparseVector = new Map();
    for (const term of document) counts.set(term, (counts.get(term) ?? 0) + 1);
    let sumSquares = 0;
    for (const [term, count] of counts) {
      const weight = (count / document.length) * this.idf(term);
      counts.set(term, weight);
      sumSquares += weight * weight;
    }
    const norm = Math.sqrt(sumSquares);
    if (norm > 0) for (const [term, weight] of counts) counts.set(term, weight / norm);
    return counts;
  }
}

/** Cosine similarity of normalised vectors; empty vectors score 0. */
export function cosine(a: SparseVector, b: SparseVector): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [term, weight] of small) dot += weight * (large.get(term) ?? 0);
  return Math.min(1, Math.max(0, dot));
}
