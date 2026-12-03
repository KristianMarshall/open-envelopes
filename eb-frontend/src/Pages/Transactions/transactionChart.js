// What the Transactions chart (TransactionsChart.jsx) shows, as pure
// functions: the names on its category axis and the amounts on its bars. The
// grid hands the chart its raw values: IDs for the envelope, account and
// vendor columns, Luxon dates, "2022-12" for the month column. Unit-tested.
import { DateTime } from "luxon";
import {
  formatMoney,
  formatMoneyNoCents,
} from "../../utils/common";

// The id of the grid's one chart (GridChartsRendererProxy and the API calls)
export const CHART_ID = "main";

// The month a transaction belongs to, "2022-12": the hidden Month column,
// which sorts and groups in order. The date is a Luxon date in the grid (new
// and edited rows) and ISO text in the loader's rows.
export const transactionMonth = (date) => {
  if (!date) return null;
  const dateTime = DateTime.isDateTime(date) ? date : DateTime.fromISO(date);
  return dateTime.isValid ? dateTime.toFormat("yyyy-MM") : null;
};

// The hidden Spent column: an outflow as a positive amount, so a chart of
// spending draws its bars upwards. Money coming in is 0, not empty: the chart
// leaves out empty values, which would shift the bars against their labels.
export const transactionSpent = (amount) =>
  typeof amount === "number" && amount < 0 ? -amount : 0;

// The lookups a name comes from, by column field (the loader's maps)
const NAMES = {
  categoryID: ["categoryMap", "categoryName"],
  accountID: ["accountMap", "accountName"],
  vendorID: ["vendorMap", "vendorName"],
};

/**
 * The text the chart shows for one value of a dimension column.
 * @param {string} field - the column's field
 * @param {*} value - the value the grid gave the chart
 * @param {object} maps - the page loader's { categoryMap, accountMap, vendorMap }
 */
export const dimensionLabel = (field, value, maps) => {
  if (value === null || value === undefined || value === "")
    return field === "vendorID" ? "No vendor" : "None";
  if (NAMES[field]) {
    const [map, name] = NAMES[field];
    return maps[map]?.[value]?.[name] ?? String(value);
  }
  if (field === "month") {
    const month = DateTime.fromFormat(String(value), "yyyy-MM");
    return month.isValid ? month.toFormat("LLL yyyy") : String(value);
  }
  if (DateTime.isDateTime(value)) return value.toISODate();
  if (value instanceof Date) return DateTime.fromJSDate(value).toISODate();
  return value;
};

// A series value as currency; a pie hands its formatter the item, not the number
export const chartAmount = (value) => {
  const amount = value !== null && typeof value === "object" ? value.value : value;
  return typeof amount === "number" ? formatMoney(amount) : "";
};

// The value axis of each chart type (a pie has none), and the widths that
// keep amounts ("$5,000") and envelope names readable on a vertical axis
const VALUE_AXIS = { column: "yAxis", bar: "xAxis", line: "yAxis", area: "yAxis" };
const AMOUNT_WIDTH = 60;
const BAR_NAME_WIDTH = 110;

/**
 * The props ChartsRenderer built for a chart type, with the app's formatting:
 * currency on the values and the value axis, and room for names on a bar
 * chart's category axis. The amounts follow privacy mode; the axis gets a new
 * formatter on every call, so MUI draws its ticks again when the switch flips.
 */
export const formatChartProps = (type, props) => {
  const formatted = {
    ...props,
    series: props.series.map((series) => ({
      ...series,
      valueFormatter: chartAmount,
    })),
  };
  const axis = VALUE_AXIS[type];
  if (axis)
    formatted[axis] = props[axis].map((config) => ({
      ...config,
      valueFormatter: (value) => formatMoneyNoCents(value),
      ...(axis === "yAxis" && { width: AMOUNT_WIDTH }),
    }));
  if (type === "bar")
    formatted.yAxis = props.yAxis.map((config) => ({
      ...config,
      width: BAR_NAME_WIDTH,
    }));
  return formatted;
};
