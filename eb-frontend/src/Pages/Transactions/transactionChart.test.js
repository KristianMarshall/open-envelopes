import { afterEach, describe, expect, test } from "vitest";
import { DateTime } from "luxon";
import {
  chartAmount,
  dimensionLabel,
  formatChartProps,
  transactionMonth,
  transactionSpent,
} from "./transactionChart";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

describe("the hidden Month and Spent columns", () => {
  test("a month is yyyy-MM, from ISO text or a Luxon date", () => {
    expect(transactionMonth("2022-12-19")).toBe("2022-12");
    expect(transactionMonth(DateTime.fromISO("2022-09-01"))).toBe("2022-09");
    expect(transactionMonth(null)).toBe(null);
    expect(transactionMonth("not a date")).toBe(null);
  });

  test("spending is positive and money coming in is 0, never empty", () => {
    expect(transactionSpent(-42.18)).toBe(42.18);
    expect(transactionSpent(2100)).toBe(0);
    expect(transactionSpent(undefined)).toBe(0);
  });
});

describe("dimensionLabel", () => {
  const maps = {
    categoryMap: { 5: { categoryName: "Groceries" } },
    accountMap: { 1: { accountName: "Chequing" } },
    vendorMap: { 2: { vendorName: "FreshMart" } },
  };

  test("IDs become the names the grid shows", () => {
    expect(dimensionLabel("categoryID", 5, maps)).toBe("Groceries");
    expect(dimensionLabel("accountID", 1, maps)).toBe("Chequing");
    expect(dimensionLabel("vendorID", 2, maps)).toBe("FreshMart");
    expect(dimensionLabel("categoryID", 99, maps)).toBe("99");
  });

  test("the no-vendor group and other empty values are named", () => {
    expect(dimensionLabel("vendorID", "", maps)).toBe("No vendor");
    expect(dimensionLabel("transactionMemo", null, maps)).toBe("None");
  });

  test("months and dates are text the chart can show", () => {
    expect(dimensionLabel("month", "2022-12", maps)).toBe("Dec 2022");
    expect(dimensionLabel("transactionDate", DateTime.fromISO("2022-12-19"), maps)).toBe(
      "2022-12-19",
    );
    expect(dimensionLabel("transactionMemo", "Weekly shop", maps)).toBe("Weekly shop");
  });
});

describe("chart formatting", () => {
  test("amounts are currency, a pie's item included", () => {
    expect(chartAmount(1083.59)).toBe("$1,083.59");
    expect(chartAmount({ value: -42.5 })).toBe("-$42.50");
    expect(chartAmount(null)).toBe("");
  });

  test("a column chart's value axis and series get currency", () => {
    const props = formatChartProps("column", {
      xAxis: [{ data: ["Rent"] }],
      yAxis: [{ label: "" }],
      series: [{ id: "spent", data: [1200] }],
    });
    expect(props.yAxis[0].valueFormatter(1200)).toBe("$1,200");
    expect(props.yAxis[0].width).toBe(60);
    expect(props.xAxis[0].valueFormatter).toBeUndefined();
    expect(props.series[0].valueFormatter(1200)).toBe("$1,200.00");
  });

  test("a bar chart's values run along x and its names get room", () => {
    const props = formatChartProps("bar", {
      xAxis: [{ label: "" }],
      yAxis: [{ data: ["Groceries"] }],
      series: [{ id: "spent", data: [12] }],
    });
    expect(props.xAxis[0].valueFormatter(12)).toBe("$12");
    expect(props.yAxis[0]).toMatchObject({ data: ["Groceries"], width: 110 });
  });

  test("in privacy mode the value axis and the series hide their amounts", () => {
    setPrivate(true);
    const props = formatChartProps("column", {
      xAxis: [{ data: ["Rent"] }],
      yAxis: [{ label: "" }],
      series: [{ id: "spent", data: [1200] }],
    });
    expect(props.yAxis[0].valueFormatter(1200)).toBe("$••••");
    expect(props.series[0].valueFormatter(1200)).toBe("$••••");
    expect(chartAmount({ value: -42.5 })).toBe("$••••");
  });

  test("a pie has no axes", () => {
    const props = formatChartProps("pie", { series: [{ data: [] }] });
    expect(props.xAxis).toBeUndefined();
    expect(props.series[0].valueFormatter).toBe(chartAmount);
  });
});
