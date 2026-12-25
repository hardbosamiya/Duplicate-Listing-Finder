import type { ProductGroup } from "@/lib/types";

export const rupees = (n: number | null) => (n === null ? "No price" : `₹${n.toLocaleString("en-IN")}`);
export const score = (n: number | null) => (n === null ? "n/a" : n.toFixed(2));

/** Bucket and filter on the value people see, so 0.8497 (shown as 0.85) is not "below 0.85". */
export const rounded = (n: number) => Math.round(n * 100) / 100;

export function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Spells out what separates this group from its siblings, since sellers often put it in details. */
export function variant({ attributes: a }: ProductGroup): string {
  return [
    a.ram, a.storage, a.battery, a.wattage, a.volume, a.shoeSize, a.dialSize, a.bedSize, a.screenSize, a.color,
    a.packQuantity !== "1" && `pack of ${a.packQuantity}`, a.condition !== "new" && a.condition,
  ].filter(Boolean).join(", ");
}
