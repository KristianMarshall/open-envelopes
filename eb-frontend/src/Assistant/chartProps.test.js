import { expect, test } from "vitest";
import { chartProps } from "./chartProps";

const input = {
  title: "Spending",
  labels: ["Groceries", "Rent"],
  series: [
    { name: "Spent", values: [250, 1200] },
    { name: "Budget", values: [300, 1200] },
  ],
};

test("a bar chart has a band axis and a series per name", () => {
  expect(chartProps({ kind: "bar", ...input })).toEqual({
    kind: "bar",
    title: "Spending",
    props: {
      xAxis: [{ data: ["Groceries", "Rent"], scaleType: "band" }],
      series: [
        { label: "Spent", data: [250, 1200] },
        { label: "Budget", data: [300, 1200] },
      ],
    },
  });
});

test("a line chart has a point axis", () => {
  expect(chartProps({ kind: "line", ...input }).props.xAxis[0].scaleType).toBe(
    "point",
  );
});

test("a pie chart uses the first series, one slice per label", () => {
  expect(chartProps({ kind: "pie", ...input }).props.series).toEqual([
    {
      data: [
        { id: 0, label: "Groceries", value: 250 },
        { id: 1, label: "Rent", value: 1200 },
      ],
    },
  ]);
});
