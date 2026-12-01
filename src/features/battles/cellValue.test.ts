import { describe, expect, it } from "vitest";
import { cellValue } from "./cellValue";

describe("cellValue", () => {
  it("shows damage, a share of the column or of all, or efficiency", () => {
    expect(cellValue("raw", 42990, 168000, 300000, 1.2).main).toBe("42,990");
    expect(cellValue("col", 42990, 168000, 300000, 1.2).main).toBe("26%");
    expect(cellValue("all", 42990, 168000, 300000, 1.2).main).toBe("14%");
    expect(cellValue("eff", 42990, 168000, 300000, 1.2).main).toBe("120%");
  });

  it("puts the share beside the damage in the combined choices", () => {
    expect(cellValue("rawCol", 42990, 168000, 300000, 1.2)).toEqual({
      main: "42,990",
      share: "26%",
      bar: 42990 / 168000,
    });
    expect(cellValue("rawAll", 42990, 168000, 300000, 1.2)).toMatchObject({
      main: "42,990",
      share: "14%",
    });
  });

  it("calls a share too small to round up <1%, not 0%", () => {
    expect(cellValue("rawCol", 500, 168000, 300000, null).share).toBe("<1%");
    expect(cellValue("col", 500, 168000, 300000, null).main).toBe("<1%");
  });

  it("bars show the share in view: of the column for plain damage, none for efficiency", () => {
    expect(cellValue("raw", 42000, 168000, 300000, 1).bar).toBe(0.25);
    expect(cellValue("all", 30000, 168000, 300000, 1).bar).toBe(0.1);
    expect(cellValue("eff", 30000, 168000, 300000, 1).bar).toBeUndefined();
  });
});
