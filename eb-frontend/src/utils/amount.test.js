import { expect, test } from "vitest";
import { parseSpending } from "./amount";

test("parseSpending: an amount without a sign is money spent", () => {
  expect(parseSpending("45")).toBe(-45);
  expect(parseSpending("$1,200.50")).toBe(-1200.5);
  expect(parseSpending("=12.5*3")).toBe(-37.5);
  expect(parseSpending("-45")).toBe(-45);
  expect(parseSpending("=-20-5.5")).toBe(-25.5);
  expect(parseSpending("+45")).toBe(45);
  expect(parseSpending("=+20*2")).toBe(40);
  expect(parseSpending("abc")).toBeNaN();
  expect(parseSpending("")).toBeNaN();
});
