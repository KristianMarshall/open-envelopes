// The activity grid's columns. The main ones show; the optional fields (fill
// time, the broker's fill amount, the CAD booking date, the conversion rate
// and memo) are hidden until some row in view has a value or they are turned
// on in the Columns panel (`ActivityGrid`).
import { DateTime } from "luxon";
import { dateColumn } from "../../Components/CustomColumns";
import { toISODate } from "../../Undo/resources/portfolioActivityColumns";
import { ACTIVITY_TYPES } from "./activityFields";
import { ActivityTypeChip } from "./PortfolioCards";
import {
  formatOwnCurrency,
  formatShares,
  formatSignedCad,
  signClass,
} from "./portfolioFormat";
import { SymbolEditCell } from "./SymbolEditCell";

/** The optional columns, which `ActivityGrid` shows when they have a value */
export const OPTIONAL_FIELDS = [
  "activityFillTime",
  "activityNativeAmount",
  "activityBookingDate",
  "activityConversionRate",
  "activityConversionMemo",
];

const typeOptions = Object.entries(ACTIVITY_TYPES).map(([value, { label }]) => ({
  value,
  label,
}));

// The hidden "New Row" column is the grid's only sort (descending). It orders
// rows like the server does (date, then ID, newest first) with rows added in
// the grid on top, so a row that arrives later (another session's) lands
// where it belongs. MUI inverts a descending comparator, so this one is
// written for ascending order.
const compareActivities = (_a, _b, paramsA, paramsB) => {
  const a = paramsA.api.getRow(paramsA.id);
  const b = paramsB.api.getRow(paramsB.id);
  return (
    Number(Boolean(a.newRow)) - Number(Boolean(b.newRow)) ||
    String(toISODate(a.activityDate)).localeCompare(
      String(toISODate(b.activityDate)),
    ) ||
    a.activityID - b.activityID
  );
};

// Nothing for a field the row's type doesn't use
const blankIfNull = (format) => (value) => (value == null ? "" : format(value));

/**
 * @param {object[]} accounts - The investment accounts
 * @param {object[]} securities - The saved securities
 * @param {Function} renderActions - The Actions column's cell
 */
export function activityColumns(accounts, securities, renderActions) {
  const currencyOf = (row) =>
    securities.find((security) => security.securityID === row.securityID)
      ?.securityCurrency;
  const ownCurrency = (value, row) =>
    value == null ? "" : formatOwnCurrency(value, currencyOf(row));

  return [
    { field: "activityDate", headerName: "Date", ...dateColumn },
    {
      field: "portfolioAccountID",
      headerName: "Account",
      type: "singleSelect",
      valueOptions: accounts,
      getOptionValue: (account) => account.portfolioAccountID,
      getOptionLabel: (account) => account.portfolioAccountName,
      width: 130,
      editable: true,
    },
    {
      field: "activityType",
      headerName: "Type",
      type: "singleSelect",
      valueOptions: typeOptions,
      width: 125,
      editable: true,
      renderCell: ({ value }) => <ActivityTypeChip type={value} />,
    },
    {
      field: "securityID",
      headerName: "Symbol",
      type: "singleSelect",
      valueOptions: securities,
      getOptionValue: (security) => security.securityID,
      getOptionLabel: (security) => security.securitySymbol,
      // Room for "XEQT.TO" beside the edit cell's clear and open buttons
      width: 160,
      editable: true,
      renderEditCell: (params) => <SymbolEditCell {...params} />,
    },
    {
      field: "activityQuantity",
      headerName: "Shares",
      type: "number",
      width: 90,
      editable: true,
      valueFormatter: blankIfNull(formatShares),
    },
    {
      field: "activityPrice",
      headerName: "Price",
      type: "number",
      width: 110,
      editable: true,
      valueFormatter: ownCurrency,
    },
    {
      field: "activityFee",
      headerName: "Fee",
      type: "number",
      width: 80,
      editable: true,
      valueFormatter: ownCurrency,
    },
    {
      field: "activityAmount",
      headerName: "CAD amount",
      type: "number",
      width: 130,
      editable: true,
      // A security's trade can wait for the broker's CAD amount
      valueFormatter: (value, row) =>
        value == null && row.securityID
          ? "Not converted"
          : blankIfNull(formatSignedCad)(value),
      cellClassName: signClass,
    },
    {
      field: "activityMemo",
      headerName: "Memo",
      flex: 1,
      minWidth: 170,
      editable: true,
    },
    {
      field: "activityFillTime",
      headerName: "Fill time",
      width: 210,
      editable: true,
      // Shown as the time in the fill's own zone ("2:02 PM EST"); edited as
      // the ISO text with its offset, which the API takes
      valueFormatter: (value) =>
        value
          ? DateTime.fromISO(value, { setZone: true }).toFormat("h:mm a ZZZZ")
          : "",
    },
    {
      field: "activityNativeAmount",
      headerName: "Broker fill amount",
      type: "number",
      width: 150,
      editable: true,
      valueFormatter: ownCurrency,
    },
    {
      field: "activityBookingDate",
      headerName: "CAD booking date",
      ...dateColumn,
    },
    {
      field: "activityConversionRate",
      headerName: "Conversion rate",
      type: "number",
      width: 130,
      editable: true,
    },
    {
      field: "activityConversionMemo",
      headerName: "Conversion memo",
      width: 170,
      editable: true,
    },
    {
      field: "newRow",
      headerName: "New Row",
      width: 0,
      editable: false,
      hideable: false,
      sortComparator: compareActivities,
    },
    { field: "Actions", type: "actions", width: 45, renderCell: renderActions },
  ];
}
