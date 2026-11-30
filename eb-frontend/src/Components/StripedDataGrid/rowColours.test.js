import { describe, expect, test } from "vitest";
import { createTheme } from "@mui/material";
import { ROW_TINTS, rowClassName, rowColourStyles } from "./rowColours";

describe("rowClassName", () => {
  test("stripes the 1st, 3rd, ... rows of the page", () => {
    expect(rowClassName(0)).toBe("stripe");
    expect(rowClassName(1)).toBe("");
    expect(rowClassName(2)).toBe("stripe");
  });

  test("adds the tint beside the stripe", () => {
    expect(rowClassName(0, "warning")).toBe("stripe tint-warning");
    expect(rowClassName(1, "heading")).toBe("tint-heading");
  });

  test("ignores a tint that isn't one", () => {
    expect(rowClassName(1, "purple")).toBe("");
    expect(rowClassName(1, undefined)).toBe("");
  });
});

describe("rowColourStyles", () => {
  test("has a rule for every tint, setting its colour", () => {
    const styles = rowColourStyles(createTheme());
    for (const name of Object.keys(ROW_TINTS)) {
      const key = Object.keys(styles).find((k) => k.endsWith(`.tint-${name}`));
      expect(styles[key]["--row-tint"]).toMatch(/^(rgba|#)/);
    }
  });

  test("a tint sets only the tint, never the shade, so hover still shows", () => {
    const theme = createTheme();
    for (const tint of Object.values(ROW_TINTS))
      expect(tint(theme)).not.toHaveProperty("--row-shade");
  });
});
