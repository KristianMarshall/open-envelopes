import { expect, test } from "vitest";
import { priceChange, priceMarks, priceTicks } from "./priceChart";

const daily = (...dates) => dates.map((date, index) => ({ date, close: 10 + index }));
/** A price every `minutes` from 9:30 on each date, in the browser's zone */
const intraday = (minutes, ...dates) =>
  dates.flatMap((date) =>
    Array.from({ length: 390 / minutes }, (_, bar) => ({
      at: new Date(Date.parse(`${date}T09:30:00`) + bar * minutes * 60_000).toISOString(),
      date,
      close: 10,
    })),
  );

test("the change counts from the close before the range", () => {
  expect(priceChange({ close: 40 }, [{ close: 45 }, { close: 50 }])).toEqual({
    price: 50,
    change: 10,
    percent: 0.25,
  });
});

test("the labels are hours for a day and days for a week", () => {
  const day = priceTicks(intraday(5, "2022-12-20"));
  // 10 to 3, on the hour
  expect([...day.keys()]).toEqual([6, 18, 30, 42, 54, 66]);
  const week = priceTicks(intraday(30, "2022-12-14", "2022-12-15", "2022-12-16", "2022-12-19", "2022-12-20"));
  expect([...week.keys()]).toEqual([13, 26, 39, 52]);
  expect(week.get(13)).toMatch(/15/);
});

test("the labels are months or years for a longer range, at most six", () => {
  const months = Array.from({ length: 12 }, (_, month) => `2022-${String(month + 1).padStart(2, "0")}-15`);
  expect([...priceTicks(daily(...months)).keys()]).toEqual([1, 3, 5, 7, 9, 11]);
  const years = priceTicks(daily("2018-12-31", "2019-06-03", "2020-06-01", "2021-06-01", "2022-06-01"));
  expect([...years.values()]).toEqual(["2019", "2020", "2021", "2022"]);
});

test("a mark goes on the price at its trade's time, or the day's first", () => {
  const points = intraday(30, "2022-12-19", "2022-12-20");
  const trade = (activityID, fields) => ({ activityID, securityID: 5, activityType: "buy", ...fields });
  const marks = priceMarks(
    [
      trade(1, { activityDate: "2022-12-20", activityFillTime: new Date("2022-12-20T10:40:00").toISOString() }),
      trade(2, { activityDate: "2022-12-19", activityType: "sell" }),
      trade(3, { activityDate: "2022-12-01" }),
      trade(4, { activityDate: "2022-12-19", activityType: "dividend" }),
      trade(5, { activityDate: "2022-12-19", securityID: 6 }),
    ],
    5,
    points,
  );
  expect(marks.map(({ activityID, x }) => [activityID, x])).toEqual([
    [1, 15],
    [2, 0],
  ]);
});
