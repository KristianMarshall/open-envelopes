import { expect, test } from "vitest";
import { inRange, rangeStart } from "./chartOptions";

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
  expect(inRange(history, "All", "2022-12-20")).toEqual(history);
});
