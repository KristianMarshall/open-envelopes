import { expect, test } from "vitest";
import {
  clampAssistantDrawerWidth,
  maxAssistantDrawerWidth,
} from "./assistantDrawerWidth";

test("the drawer width stays within its minimum and 70% of the viewport", () => {
  expect(clampAssistantDrawerWidth(200, 1200)).toBe(320);
  expect(clampAssistantDrawerWidth(900, 1200)).toBe(840);
  expect(maxAssistantDrawerWidth(1920)).toBe(1344);
  expect(maxAssistantDrawerWidth(400)).toBe(320);
  expect(clampAssistantDrawerWidth(500, 600)).toBe(420);
});

test("invalid widths fall back to the default", () => {
  expect(clampAssistantDrawerWidth(Number.NaN, 1200)).toBe(380);
});
