import { expect, test } from "vitest";
import { getContrastRatio } from "@mui/material/styles";
import {
  colourFromSliders,
  hexToHsl,
  hslToHex,
  readableAccent,
  slidersFromColour,
} from "./accentColour";

const hue = (colour) => Math.round(hexToHsl(colour).hue);

test("a colour that already reads on white is kept", () => {
  expect(readableAccent("#8e24aa")).toBe("#8e24aa");
  expect(readableAccent("#8E24AA")).toBe("#8e24aa");
  expect(readableAccent("#000000")).toBe("#000000");
});

test("a very light colour is darkened to 4.5:1 and keeps its hue", () => {
  for (const light of ["#ffeb3b", "#e1f5fe", "#fff59d", "#ffcdd2"]) {
    const used = readableAccent(light);
    expect(getContrastRatio(used, "#fff"), light).toBeGreaterThanOrEqual(4.5);
    // Just enough: not noticeably darker than it has to be
    expect(getContrastRatio(used, "#fff"), light).toBeLessThan(4.7);
    expect(Math.abs(hue(used) - hue(light)), light).toBeLessThanOrEqual(2);
  }
});

test("white, grey and pure colours are adjusted too", () => {
  expect(readableAccent("#ffffff")).toMatch(/^#([0-9a-f]{2})\1\1$/);
  expect(getContrastRatio(readableAccent("#ffffff"), "#fff")).toBeGreaterThanOrEqual(4.5);
  expect(readableAccent("#cccccc")).toMatch(/^#([0-9a-f]{2})\1\1$/);
  expect(getContrastRatio(readableAccent("#cccccc"), "#fff")).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(readableAccent("#00ff00"), "#fff")).toBeGreaterThanOrEqual(4.5);
  expect(hue(readableAccent("#00ff00"))).toBe(120);
  expect(readableAccent("#0000ff")).toBe("#0000ff");
  expect(hue(readableAccent("#ff0000"))).toBe(0);
});

test("an adjusted colour is not adjusted again", () => {
  const once = readableAccent("#ffeb3b");
  expect(readableAccent(once)).toBe(once);
});

test("hex and hsl convert both ways", () => {
  expect(hslToHex(0, 100, 50)).toBe("#ff0000");
  expect(hslToHex(120, 100, 25)).toBe("#008000");
  expect(hexToHsl("#0000ff")).toMatchObject({ hue: 240, saturation: 100, lightness: 50 });
  expect(hexToHsl("#808080")).toMatchObject({ hue: 0, saturation: 0 });
});

test("the sliders make a colour and read one back", () => {
  expect(slidersFromColour(colourFromSliders(200, 50))).toEqual({ hue: 200, depth: 50 });
  expect(slidersFromColour("#ffffff").depth).toBe(0);
  expect(slidersFromColour("#000000").depth).toBe(100);
});
