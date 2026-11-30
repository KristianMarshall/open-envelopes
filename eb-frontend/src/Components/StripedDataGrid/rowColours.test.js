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
    expect(rowClassName(0, "warning")).toBe("stripe tinted tint-warning");
    expect(rowClassName(1, "heading")).toBe("tinted tint-heading");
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

  test("tinted rows are shaded in a neutral colour, plain ones in the accent", () => {
    const styles = rowColourStyles(createTheme());
    const plain = Object.entries(styles).find(([k]) => !k.includes(",") && k.endsWith("MuiDataGrid-row"))[1];
    const tinted = Object.entries(styles).find(([k]) => k.endsWith(".tinted"))[1];
    expect(plain["--shade-hover"]).toBe("rgba(25, 118, 210, 0.2)");
    expect(tinted["--shade-hover"]).toBe("rgba(0, 0, 0, 0.12)");
  });

  test("a tint sets only the tint, never the shade, so hover still shows", () => {
    const theme = createTheme();
    for (const tint of Object.values(ROW_TINTS))
      expect(tint(theme)).not.toHaveProperty("--row-shade");
  });
});
