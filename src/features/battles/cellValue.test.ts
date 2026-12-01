import { describe, expect, it } from "vitest";
import { cellValue } from "./cellValue";

describe("cellValue", () => {
  it("shows damage, a share of the column or of all, or efficiency", () => {
    expect(cellValue("raw", 42990, 168000, 300000, 1.2).main).toBe("42,990");
    expect(cellValue("col", 42990, 168000, 300000, 1.2).main).toBe("26%");
    expect(cellValue("all", 42990, 168000, 300000, 1.2).main).toBe("14%");
    expect(cellValue("eff", 42990, 168000, 300000, 1.2).main).toBe("120%");
  });
});
