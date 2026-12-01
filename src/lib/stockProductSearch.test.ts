import { describe, expect, it } from "vitest";
import { filterCurrentStockRows, normaliseSkuParts, skuHasAllParts } from "./stockProductSearch";

const rows = [
  { product_id: 1, sku: "PLAN-BLUE", product_name: "Blue Planter" },
  { product_id: 2, sku: "STAND-01", product_name: "Planter Stand", child_skus: "STAND-01-L STAND-01-S" },
  { product_id: 3, sku: "BSF-INS-1020-128-BK-01", product_name: "Black insert" },
  { product_id: 4, sku: "BSF-INS-1020-128-BK-02", product_name: "Black insert two" },
  { product_id: 5, sku: "BSF-INS-1021-128-BK-01", product_name: "Other size" },
  { product_id: 6, sku: "BSF-TRA-1020-SH-WH-WH", product_name: "White group", child_skus: "BSF-TRA-1020-SH-WH-WH-01" },
];

describe("filterCurrentStockRows", () => {
  it("filters the current result set by SKU", () => {
    expect(filterCurrentStockRows(rows, "blue")).toEqual([rows[0]]);
  });

  it("filters by product name or child SKU", () => {
    expect(filterCurrentStockRows(rows, "planter stand")).toEqual([rows[1]]);
    expect(filterCurrentStockRows(rows, "01-l")).toEqual([rows[1]]);
  });

  it("returns all rows for an empty query", () => {
    expect(filterCurrentStockRows(rows, "")).toEqual(rows);
  });

  it("matches a SKU only when every hyphen part is present, in any order", () => {
    expect(normaliseSkuParts(["BSF", "1020", "01"])).toEqual(["bsf", "1020", "01"]);
    expect(skuHasAllParts("BSF-INS-1020-128-BK-01", ["bsf", "1020", "01"])).toBe(true);
    expect(skuHasAllParts("BSF-INS-1020-128-BK-02", ["bsf", "1020", "01"])).toBe(false);
    expect(skuHasAllParts("BSF-INS-1020-128-BK", ["20"])).toBe(false);

    expect(filterCurrentStockRows(rows, "", ["1020", "01", "BSF"]).map((row) => row.product_id)).toEqual([3, 6]);
    expect(filterCurrentStockRows(rows, "", ["BSF-1020-02"]).map((row) => row.sku)).toEqual(["BSF-INS-1020-128-BK-02"]);
  });
});
