import { expect, test } from "vitest";
import { gainBands, holdingPoints, tradeMarks } from "./holdingChart";

test("a holding's points run from its first day held to its last", () => {
  const history = [
    { date: "2022-12-01", cash: 10 },
    { date: "2022-12-02", cash: 0, value5: 100, cost5: 90 },
    { date: "2022-12-03", cash: 100 },
    { date: "2022-12-04", cash: 0, value5: null, cost5: 95 },
    { date: "2022-12-05", cash: 100 },
  ];
  expect(holdingPoints(history, 5)).toEqual([
    { date: "2022-12-02", value: 100, cost: 90 },
    { date: "2022-12-03", value: null, cost: null },
    { date: "2022-12-04", value: null, cost: 95 },
  ]);
  expect(holdingPoints(history, 6)).toEqual([]);
});

test("the band between the lines changes colour where they cross", () => {
  const bands = gainBands([
    { x: 0, value: 110, cost: 100 },
    { x: 10, value: 90, cost: 100 },
    { x: 20, value: 80, cost: 100 },
  ]);
  expect(bands).toEqual([
    {
      positive: true,
      points: [
        { x: 0, y: 110 },
        { x: 5, y: 100 },
        { x: 5, y: 100 },
        { x: 0, y: 100 },
      ],
    },
    {
      positive: false,
      points: [
        { x: 5, y: 100 },
        { x: 10, y: 90 },
        { x: 20, y: 80 },
        { x: 20, y: 100 },
        { x: 10, y: 100 },
        { x: 5, y: 100 },
      ],
    },
  ]);
});

test("an unknown value ends a band, and a lone day is none", () => {
  const bands = gainBands([
    { x: 0, value: 110, cost: 100 },
    { x: 1, value: 120, cost: 100 },
    { x: 2, value: null, cost: 100 },
    { x: 3, value: 90, cost: 100 },
  ]);
  expect(bands).toHaveLength(1);
  expect(bands[0].points).toHaveLength(4);
});

test("a mark per buy and sale of the holding, on its value", () => {
  const points = [
    { date: "2022-12-01", value: 100, cost: 100 },
    { date: "2022-12-02", value: null, cost: 150 },
  ];
  const activities = [
    { activityID: 1, securityID: 5, activityType: "buy", activityDate: "2022-12-01" },
    { activityID: 2, securityID: 5, activityType: "dividend", activityDate: "2022-12-01" },
    { activityID: 3, securityID: 6, activityType: "buy", activityDate: "2022-12-01" },
    { activityID: 4, securityID: 5, activityType: "sell", activityDate: "2022-12-02" },
    { activityID: 5, securityID: 5, activityType: "buy", activityDate: "2022-11-01" },
  ];
  expect(
    tradeMarks(activities, 5, points).map(({ activityID, y }) => [activityID, y]),
  ).toEqual([
    [1, 100],
    [4, 150],
  ]);
});
