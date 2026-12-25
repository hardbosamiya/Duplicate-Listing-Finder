/** Every tunable number in the matcher lives here. The UI and README quote these values. */
export const CONFIG = {
  textWeights: { word: 0.3, char: 0.4, fuzzy: 0.3 },
  finalWeights: { text: 0.5, attribute: 0.25, model: 0.25 },
  /** A pair needs this final score, and no conflict, to be merged automatically. */
  matchThreshold: 0.75,
  /** Pairs between this and matchThreshold, or with incomplete evidence, go to review. */
  reviewThreshold: 0.65,
  /** Guard: strong attributes alone cannot merge listings whose text barely overlaps. */
  minTextScore: 0.4,
  maxRows: 3000,
  maxCandidatePairs: 1_500_000,
  maxAmbiguous: 100,
} as const;
