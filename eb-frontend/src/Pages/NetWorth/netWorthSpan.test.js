import { describe, expect, test } from "vitest";
import { monthIndexAt, spanChange } from "./netWorthSpan";

describe("monthIndexAt", () => {
  test("maps a pixel to the month band it is in", () => {
    // 4 months over 100..500: bands of 100px
    expect(monthIndexAt(100, 100, 500, 4)).toBe(0);
    expect(monthIndexAt(199, 100, 500, 4)).toBe(0);
    expect(monthIndexAt(200, 100, 500, 4)).toBe(1);
    expect(monthIndexAt(499, 100, 500, 4)).toBe(3);
  });

  test("clamps outside the plot", () => {
    expect(monthIndexAt(0, 100, 500, 4)).toBe(0);
    expect(monthIndexAt(900, 100, 500, 4)).toBe(3);
  });
});

const months = [
  { date: "Sep 2022", net: 100 },
  { date: "Oct 2022", net: null },
  { date: "Nov 2022", net: 250.5 },
  { date: "Dec 2022", net: 400.25 },
];

describe("spanChange", () => {
  test("is the later net minus the earlier, whichever way it is dragged", () => {
    const forward = spanChange(months, 0, 3);
    expect(forward).toMatchObject({
      from: "Sep 2022",
      to: "Dec 2022",
      start: 100,
      end: 400.25,
      change: 300.25,
    });
    expect(spanChange(months, 3, 0)).toEqual(forward);
  });

  test("a loss is negative", () => {
    expect(
      spanChange(
        [
          { date: "A", net: 5 },
          { date: "B", net: 2 },
        ],
        0,
        1,
      ).change,
    ).toBe(-3);
  });

  test("an end with no net moves inward to the nearest month that has one", () => {
    expect(spanChange(months, 1, 3)).toMatchObject({
      fromIndex: 2,
      toIndex: 3,
      change: 149.75,
    });
  });

  test("is null with fewer than two months that have a net", () => {
    expect(spanChange(months, 1, 2)).toBeNull();
    expect(spanChange(months, 2, 2)).toBeNull();
    expect(spanChange(months, 1, 1)).toBeNull();
  });
});
