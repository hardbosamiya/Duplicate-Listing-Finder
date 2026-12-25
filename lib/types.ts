export interface Listing {
  id: string;
  seller: string;
  brand: string;
  category: string;
  title: string;
  details: string;
  /** null when the source value was missing or not a number. */
  price: number | null;
}

export type AttributeKey =
  | "productType" | "condition" | "packQuantity" | "connectivity"
  | "ram" | "storage" | "battery" | "wattage" | "volume"
  | "shoeSize" | "dialSize" | "bedSize" | "screenSize"
  | "includedItems" | "audience" | "color";

export type Attributes = Partial<Record<AttributeKey, string>>;

export interface PreparedListing extends Listing {
  brandKey: string;
  /** Text fed to the similarity measures. Typos are deliberately left in. */
  normalizedTitle: string;
  /** What remains of the title once brand, type, specs and noise are removed, e.g. ["note","11","pro"]. */
  model: string[];
  attributes: Attributes;
  /** Attributes stated differently in the title and in the details. */
  contradictions: string[];
}

export type Decision = "match" | "review" | "different";

export interface PairResult {
  a: string;
  b: string;
  word: number;
  char: number;
  fuzzy: number;
  text: number;
  attribute: number;
  model: number;
  final: number;
  matching: string[];
  conflicts: string[];
  missing: string[];
  decision: Decision;
  /** True when the only thing blocking a match is an attribute one seller left out. */
  onlyMissing: boolean;
  explanation: string;
}

export interface ValidationIssue {
  row: number;
  id: string;
  severity: "error" | "warning";
  message: string;
}

export interface ValidationReport {
  totalRows: number;
  validRows: number;
  excludedRows: number;
  missingDetails: number;
  categories: { name: string; count: number }[];
  brands: { name: string; count: number }[];
  issues: ValidationIssue[];
}

export interface GroupMember extends PreparedListing {
  /** Mean final score against the other members; null for singletons. */
  confidence: number | null;
}

export interface ProductGroup {
  id: string;
  title: string;
  brand: string;
  category: string;
  count: number;
  confidence: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  attributes: Attributes;
  model: string;
  explanation: string;
  members: GroupMember[];
}

export interface AmbiguousMatch {
  pair: PairResult;
  groupA: string;
  groupB: string;
  titleA: string;
  titleB: string;
}

export interface Summary {
  totalListings: number;
  distinctProducts: number;
  duplicateGroups: number;
  singletonGroups: number;
  listingsInDuplicateGroups: number;
  redundantListings: number;
  averageConfidence: number | null;
  minimumConfidence: number | null;
  candidatePairs: number;
  matchedPairs: number;
  ambiguousMatches: number;
  processingMs: number;
}

export interface AnalysisResult {
  summary: Summary;
  groups: ProductGroup[];
  ambiguous: AmbiguousMatch[];
}

export interface AnalyzeResponse extends AnalysisResult {
  validation: ValidationReport;
  groupsCsv: string;
}
