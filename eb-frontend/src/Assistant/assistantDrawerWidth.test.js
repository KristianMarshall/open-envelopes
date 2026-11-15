import { expect, test } from "vitest";
import {
  clampAssistantDrawerWidth,
  maxAssistantDrawerWidth,
} from "./assistantDrawerWidth";

test("the drawer width stays within its minimum, maximum and viewport limit", () => {
  expect(clampAssistantDrawerWidth(200, 1200)).toBe(320);
  expect(clampAssistantDrawerWidth(900, 1200)).toBe(720);
  expect(maxAssistantDrawerWidth(600)).toBe(360);
  expect(clampAssistantDrawerWidth(400, 600)).toBe(360);
});

test("invalid widths fall back to the default", () => {
  expect(clampAssistantDrawerWidth(Number.NaN, 1200)).toBe(380);
});
