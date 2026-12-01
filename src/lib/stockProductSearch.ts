const stockSearchFields = [
  "sku",
  "product_name",
  "name",
  "child_skus",
  "parent_sku",
] as const;

const skuCandidateFields = ["sku", "parent_sku", "child_skus"] as const;

export const MAX_SKU_PARTS = 8;

function normalise(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim().toLocaleLowerCase()
    : "";
}

export function normaliseSkuParts(parts: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of parts) {
    for (const token of String(raw).split("-")) {
      const part = token.trim().toLocaleLowerCase();
      if (!part || seen.has(part)) continue;
      seen.add(part);
      result.push(part);
      if (result.length >= MAX_SKU_PARTS) return result;
    }
  }
  return result;
}

export function skuHasAllParts(sku: string, parts: readonly string[]): boolean {
  if (parts.length === 0) return true;
  const segments = new Set(
    sku.split("-").map((segment) => segment.trim().toLocaleLowerCase()).filter(Boolean),
  );
  return parts.every((part) => segments.has(part));
}

function candidateSkus(row: Record<string, unknown>): string[] {
  const skus: string[] = [];
  for (const field of skuCandidateFields) {
    const text = normalise(row[field]);
    if (!text) continue;
    for (const sku of text.split(/\s+/)) {
      if (sku) skus.push(sku);
    }
  }
  return skus;
}

export function filterCurrentStockRows<T extends Record<string, unknown>>(
  rows: readonly T[],
  queryValue: string,
  skuParts: readonly string[] = [],
): T[] {
  const query = normalise(queryValue);
  const parts = normaliseSkuParts(skuParts);
  if (!query && parts.length === 0) return [...rows];

  return rows.filter((row) => {
    const textMatch = !query || stockSearchFields.some((field) => normalise(row[field]).includes(query));
    const partMatch = parts.length === 0 || candidateSkus(row).some((sku) => skuHasAllParts(sku, parts));
    return textMatch && partMatch;
  });
}
