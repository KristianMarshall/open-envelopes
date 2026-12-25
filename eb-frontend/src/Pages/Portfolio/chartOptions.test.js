import { expect, test } from "vitest";
import { inRange, rangePhrase, rangeStart, stepEnd } from "./chartOptions";

test("a range starts that long before the page's date", () => {
  expect(rangeStart("1W", "2022-12-20")).toBe("2022-12-13");
  expect(rangeStart("1M", "2022-03-31")).toBe("2022-02-28");
  // From the last day of the year before, so it counts the year's change
  expect(rangeStart("YTD", "2022-12-20")).toBe("2021-12-31");
  expect(rangeStart("All", "2022-12-20")).toBeNull();
});

test("the points in a range include the day it starts on", () => {
  const history = ["2022-12-12", "2022-12-13", "2022-12-20"].map((date) => ({ date }));
  expect(inRange(history, "1W", "2022-12-20")).toEqual(history.slice(1));
  // A range that ended earlier leaves out what came after
  expect(inRange(history, "1W", "2022-12-13")).toEqual(history.slice(0, 2));
  expect(inRange(history, "All", "2022-12-20")).toEqual(history);
});

test("a step goes to the same range just before or after", () => {
  expect(stepEnd("1W", "2022-12-20", -1)).toBe("2022-12-13");
  expect(stepEnd("1M", "2022-11-20", 1)).toBe("2022-12-20");
  // A day skips the weekend, and the year so far becomes the whole year before
  expect(stepEnd("1D", "2022-12-19", -1)).toBe("2022-12-16");
  expect(stepEnd("1D", "2022-12-16", 1)).toBe("2022-12-19");
  expect(stepEnd("YTD", "2022-12-20", -1)).toBe("2021-12-31");
  expect(rangeStart("YTD", "2021-12-31")).toBe("2020-12-31");
});

test("a range up to today is the past week, an earlier one has its dates", () => {
  expect(rangePhrase("1W", "2022-12-13", "2022-12-20", "2022-12-20")).toBe("in the past week");
  expect(rangePhrase("1W", "2022-12-06", "2022-12-13", "2022-12-20")).toMatch(/^from Dec 6.* to Dec 13/);
});
