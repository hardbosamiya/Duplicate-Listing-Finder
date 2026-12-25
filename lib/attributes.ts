import type { Attributes, AttributeKey, Listing, PreparedListing } from "./types";
import { cleanText, isTypoOf, tokenize } from "./preprocessing";

/** Product nouns, most specific first. Accessories precede the devices they mention. */
const PRODUCT_TYPES: [string, RegExp][] = [
  ["case", /\b(silicone |back |phone |mobile )?(case|cover)( compatible)?( with| for)?\b/],
  ["screen protector", /\b(tempered glass|screen (protector|guard))\b/],
  ["charger", /\b(wall |fast |usb )?(charger|adapter)\b/],
  ["earbuds", /\b(true )?(wireless |bluetooth )?(earbuds?|earphones?)\b/],
  ["headphones", /\b(wireless |bluetooth )?(headphones?|headset)\b/],
  ["speaker", /\b(wireless |bluetooth )?speakers?\b/],
  ["power bank", /\bpower ?bank\b/],
  ["mouse", /\b(wireless |bluetooth )?mouse\b/],
  ["keyboard", /\b(wireless |bluetooth )?keyboard\b/],
  ["led bulb", /\b(wifi )?(led )?bulb\b/],
  ["tv", /\b(smart )?(led )?(tv|television)\b/],
  ["smartwatch", /\bsmart ?watch\b/],
  ["fitness band", /\bfitness band\b/],
  ["smartphone", /\b(smart ?phone|mobile phone)\b/],
  ["laptop", /\blaptop\b(?! (backpack|bag))/],
  ["backpack", /\b(laptop )?backpack\b/],
  ["running shoes", /\brunning shoes?\b/],
  ["shoes", /\b(shoes?|sneakers?)\b/],
  ["water bottle", /\b(insulated )?(water )?bottle\b/],
  ["bedsheet", /\bbed ?sheets?\b/],
  ["electric kettle", /\b(electric )?kettle\b/],
  ["induction cooktop", /\b(induction )?cooktop\b/],
  ["mixer grinder", /\bmixer( grinder)?\b/],
  ["air fryer", /\bair ?fryer\b/],
];

/** Synonyms observed across sellers, mapped to one colour. See "Product identity" in the README. */
const COLORS: [string, string][] = [
  ["midnight black", "black"], ["matte black", "black"], ["ocean blue", "blue"],
  ["sky blue", "light blue"], ["light blue", "light blue"], ["dark blue", "navy"],
  ["mint green", "green"], ["rose gold", "pink gold"], ["pink gold", "pink gold"],
  ["gray", "grey"],
  ...["black", "white", "silver", "grey", "graphite", "blue", "navy", "green", "olive", "teal", "red",
    "maroon", "pink", "lavender", "purple", "indigo", "gold", "yellow", "orange", "brown", "beige",
    "transparent"].map((c): [string, string] => [c, c]),
];

/** Words worth repairing before attribute extraction. */
const VOCABULARY = [
  "smartphone", "smartwatch", "earbuds", "earbud", "earphones", "headphones", "headphone", "wireless",
  "bluetooth", "speaker", "power", "mouse", "keyboard", "fitness", "laptop", "backpack", "running", "shoes",
  "insulated", "water", "bottle", "bedsheet", "electric", "kettle", "induction", "cooktop", "mixer", "grinder",
  "fryer", "silicone", "cover", "covers", "pillow", "compatible", "renewed", "refurbished", "certified", "storage",
  ...new Set(COLORS.flatMap(([c]) => c.split(" ")).filter((w) => w.length >= 5)),
];
const VOCABULARY_SET = new Set(VOCABULARY);

function repairTypos(text: string): string {
  return tokenize(text)
    .map((t) => (VOCABULARY_SET.has(t) ? t : VOCABULARY.find((v) => isTypoOf(t, v)) ?? t))
    .join(" ");
}

const STOP_WORDS = new Set(["with", "for", "and", "the", "of", "in", "by", "size", "ram", "rom", "storage", "compatible", "color", "colour"]);

/** Suffixes that manufacturers use for genuinely different models. */
export const VARIANT_WORDS = new Set([
  "pro", "lite", "max", "mini", "plus", "ultra", "slim", "air", "se", "fe", "neo", "prime", "elite", "s", "x", "e",
]);

/** Leaving one of these out makes a listing ambiguous between variants. */
export const VARIANT_KEYS: ReadonlySet<AttributeKey> = new Set<AttributeKey>([
  "ram", "storage", "battery", "wattage", "volume", "shoeSize", "dialSize", "bedSize", "screenSize", "color",
]);

export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  productType: "Product type", condition: "Condition", packQuantity: "Pack quantity", connectivity: "Network",
  ram: "RAM", storage: "Storage", battery: "Battery", wattage: "Wattage", volume: "Capacity",
  shoeSize: "Shoe size", dialSize: "Dial size", bedSize: "Bed size", screenSize: "Screen size",
  includedItems: "Included items", audience: "Audience", color: "Colour",
};

/**
 * Extract attributes from cleaned text; `rest` is whatever could not be explained.
 * `knownType` lets details such as "King; White" be read in the context of the title.
 */
function extract(cleaned: string, knownType?: string): { attributes: Attributes; rest: string[] } {
  let text = repairTypos(cleaned);
  const attributes: Attributes = {};
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(text);
    if (m) text = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim();
    return m;
  };
  let m: RegExpExecArray | null;

  if (take(/\b(certified )?(renewed|refurbished)\b/)) attributes.condition = "renewed";
  else if (take(/\b(second hand|pre owned|open box)\b/)) attributes.condition = "used";

  if ((m = take(/\b(?:combo )?(?:pack|set|combo) of (\d+)\b/)) || (m = take(/\b(\d+) ?(?:pack|pcs|pieces)\b/))) {
    attributes.packQuantity = String(Number(m[1]));
  }
  if ((m = take(/\b(?:with )?(\d+) (pillow covers?|jars?)\b/))) {
    attributes.includedItems = `${m[1]} ${m[2].replace(/s$/, "")}s`;
  }
  if ((m = take(/\b([345]g)\b/))) attributes.connectivity = m[1].toUpperCase();

  // Memory: explicit labels win, otherwise the smaller figure is RAM.
  const gb = (v: string, unit: string) => (unit === "tb" ? Number(v) * 1024 : Number(v));
  let ram: number | undefined;
  let storage: number | undefined;
  if ((m = take(/\b(\d+)(gb) ram\b/))) ram = gb(m[1], m[2]);
  if ((m = take(/\b(\d+)(gb|tb) (?:storage|rom)\b/))) storage = gb(m[1], m[2]);
  const loose: number[] = [];
  while ((m = take(/\b(\d+)(gb|tb)\b/))) loose.push(gb(m[1], m[2]));
  loose.sort((x, y) => x - y);
  if (loose.length >= 2) {
    ram ??= loose[0];
    storage ??= loose[loose.length - 1];
  } else if (loose.length === 1) {
    if (storage === undefined && (ram !== undefined || loose[0] >= 32)) storage = loose[0];
    else ram ??= loose[0];
  }
  if (ram !== undefined) attributes.ram = `${ram}GB`;
  if (storage !== undefined) attributes.storage = `${storage}GB`;

  if ((m = take(/\b(\d+)mah\b/))) attributes.battery = `${Number(m[1])}mAh`;
  if ((m = take(/\b(\d+(?:\.\d+)?)w\b/))) attributes.wattage = `${Number(m[1])}W`;
  if ((m = take(/\b(\d+(?:\.\d+)?)(ml|l)\b/))) {
    attributes.volume = `${Math.round(Number(m[1]) * (m[2] === "l" ? 1000 : 1))}ml`;
  }
  if ((m = take(/\b(?:size )?(uk|us|eu) ?(\d+(?:\.\d+)?)\b/))) attributes.shoeSize = `${m[1].toUpperCase()} ${Number(m[2])}`;
  if ((m = take(/\b(\d+)mm\b/))) attributes.dialSize = `${m[1]}mm`;
  if ((m = take(/\b(\d+(?:\.\d+)?)in\b/))) attributes.screenSize = `${Number(m[1])} inch`;
  if ((m = take(/\bfor (men|women|kids)\b/))) attributes.audience = m[1];

  for (const [type, re] of PRODUCT_TYPES) {
    if (take(re)) {
      attributes.productType = type;
      break;
    }
  }
  if ((attributes.productType ?? knownType) === "bedsheet" && (m = take(/\b(single|double|queen|king)( size)?\b/))) {
    attributes.bedSize = m[1];
  }
  for (const [phrase, color] of COLORS) {
    if (take(new RegExp(`\\b${phrase}\\b`))) {
      attributes.color = color;
      break;
    }
  }
  return { attributes, rest: tokenize(text).filter((t) => !STOP_WORDS.has(t)) };
}

/** Text for the similarity measures: units unified, noise gone, typos and synonyms kept. */
function similarityText(cleaned: string): string {
  return cleaned
    .replace(/\b(\d+[gt]b) (ram|storage|rom)\b/g, "$1")
    .replace(/\b(?:size )?(uk|us|eu) (\d)/g, "$1$2")
    .replace(/\b(?:combo )?(?:pack|set|combo) of (\d+)\b/g, "pack$1")
    .replace(/\bcertified renewed\b|\brefurbished\b/g, "renewed");
}

export function prepareListing(listing: Listing, brandMap: Map<string, string>, brands: string[]): PreparedListing {
  const title = cleanText(listing.title);
  const details = cleanText(listing.details);
  const rawBrand = cleanText(listing.brand);
  let brandKey = brandMap.get(rawBrand) ?? rawBrand;
  if (!brandKey) brandKey = brands.find((b) => ` ${title} `.includes(` ${b} `)) ?? "";

  // Remove the first mention of the brand, allowing one typo ("Nexaa").
  let body = title;
  if (brandKey) {
    const size = tokenize(brandKey).length;
    const tokens = tokenize(title);
    const compatibleAt = tokens.indexOf("compatible");
    for (let i = 0; i + size <= tokens.length; i++) {
      if (compatibleAt >= 0 && i > compatibleAt) break; // a phone named by its case is not the brand
      if (isTypoOf(tokens.slice(i, i + size).join(""), brandKey.replaceAll(" ", ""), 4)) {
        tokens.splice(i, size);
        break;
      }
    }
    body = tokens.join(" ");
  }

  const fromTitle = extract(body);
  const fromDetails = extract(details, fromTitle.attributes.productType);
  const attributes: Attributes = { ...fromDetails.attributes, ...fromTitle.attributes };
  // Sellers mention packs and refurbishment when they apply, so silence means one new unit.
  attributes.packQuantity ??= "1";
  attributes.condition ??= "new";
  const contradictions = (Object.keys(fromDetails.attributes) as AttributeKey[])
    .filter((k) => k !== "productType" && fromTitle.attributes[k] && fromTitle.attributes[k] !== fromDetails.attributes[k])
    .map((k) => `${ATTRIBUTE_LABELS[k]}: title says ${fromTitle.attributes[k]}, details say ${fromDetails.attributes[k]}`);

  return {
    ...listing,
    brandKey,
    normalizedTitle: similarityText([brandKey, body, details].filter(Boolean).join(" ")),
    model: fromTitle.rest,
    attributes,
    contradictions,
  };
}
