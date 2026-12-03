// The activity grid's columns: Date, Account, Type, Symbol, Ratio (a
// split's), Shares, Price, Fee, USD/CAD, Amount (CAD) and Memo. A trade's rate, fee and amount are
// settled by the API when it is saved (a typed amount works out the rate or
// fee); the USD/CAD cell shows how far the rate is from the day's close.
// While a row is edited, its amount and rate or fee follow each other
// (`TradeEditCell`).
// The optional fields (settlement date, the
// broker's fill amount and the conversion memo) are hidden until some row in
// view has a value or they are turned on in the Columns panel
// (`ActivityGrid`).
import { dateColumn, MoneyCell } from "../../Components/CustomColumns";
import { toISODate } from "../../Undo/resources/portfolioActivityColumns";
import {
  ACTIVITY_TYPES,
  isSplit,
  parseSplitRatio,
  splitRatioText,
} from "./activityFields";
import { isBudgetRow } from "./budgetRows";
import {
  ActivityTypeChip,
  BudgetChip,
  RateCell,
  SharesCell,
} from "./PortfolioCards";
import {
  formatOwnCurrency,
  sharesText,
  signedCadText,
  signClass,
} from "./portfolioFormat";
import ActivityDateEditCell from "./ActivityDateEditCell";
import {
  activityDateTime,
  dateFieldsFrom,
  timeText,
} from "./activityDateTime";
import { SymbolEditCell } from "./SymbolEditCell";
import TradeEditCell from "./TradeEditCell";

/** The optional columns, which `ActivityGrid` shows when they have a value */
export const OPTIONAL_FIELDS = [
  "activityBookingDate",
  "activityNativeAmount",
  "activityConversionMemo",
];

const typeOptions = Object.entries(ACTIVITY_TYPES).map(([value, { label }]) => ({
  value,
  label,
}));

// A fill time as a number to sort by; a row without one comes first in its day
const fillMillis = (row) =>
  row.activityFillTime ? Date.parse(row.activityFillTime) : 0;

// The hidden "New Row" column is the grid's only sort (descending). It orders
// rows by date, then fill time, then ID, newest first, with rows added in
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
    fillMillis(a) - fillMillis(b) ||
    (a.activityID ?? 0) - (b.activityID ?? 0)
  );
};

// Nothing for a field the row's type doesn't use
const blankIfNull = (format) => (value) => (value == null ? "" : format(value));

/**
 * @param {object[]} accounts - The investment accounts
 * @param {object[]} securities - The saved securities
 * @param {Function} renderActions - The Actions column's cell
 * @param {Map} typedFields - When a row's amount, rate and fee were typed in
 *   its current edit (`TradeEditCell`)
 */
export function activityColumns(
  accounts,
  securities,
  renderActions,
  typedFields,
) {
  const currencyOfSecurity = (securityID) =>
    securities.find((security) => security.securityID === securityID)
      ?.securityCurrency;
  const currencyOf = (row) => currencyOfSecurity(row.securityID);
  const ownCurrency = (value, row) =>
    value == null ? "" : formatOwnCurrency(value, currencyOf(row));
  // The amount, rate and fee follow each other while a trade is edited
  const renderTradeEditCell = (params) => (
    <TradeEditCell
      {...params}
      typedFields={typedFields}
      currencyOf={currencyOfSecurity}
    />
  );

  return [
    {
      field: "activityDate",
      headerName: "Date",
      ...dateColumn,
      width: 215,
      // One value for the date and the optional fill time of a trade
      valueGetter: (_value, row) => activityDateTime(row),
      valueSetter: (value, row) => ({
        ...row,
        ...dateFieldsFrom(value, row),
      }),
      valueFormatter: (value) =>
        [dateColumn.valueFormatter(value), timeText(value)]
          .filter(Boolean)
          .join(", "),
      renderEditCell: (params) => <ActivityDateEditCell {...params} />,
    },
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
      width: 120,
      editable: true,
      // A budget row has no security, so its chip takes the empty cell
      renderCell: ({ row, formattedValue }) =>
        isBudgetRow(row) ? <BudgetChip /> : formattedValue,
      renderEditCell: (params) => <SymbolEditCell {...params} />,
    },
    {
      // A split's ratio, new shares for old: shown "2 for 1", typed "2:1"
      // (or "2 for 1", "2/1"); blank on the other types
      field: "splitRatio",
      headerName: "Ratio",
      width: 70,
      editable: true,
      valueGetter: (_value, row) => splitRatioText(row),
      valueSetter: (value, row) => {
        const ratio = parseSplitRatio(value);
        return {
          ...row,
          activitySplitNew: ratio?.activitySplitNew ?? null,
          activitySplitOld: ratio?.activitySplitOld ?? null,
        };
      },
      // No preProcessEditCellProps: it would keep the row processing after
      // every change, and MUI ignores Enter then (see TradeEditCell.jsx).
      // Text that isn't a ratio is no ratio, which the API refuses on a split
    },
    {
      field: "activityQuantity",
      headerName: "Shares",
      type: "number",
      width: 90,
      editable: true,
      valueFormatter: blankIfNull(sharesText),
      renderCell: (params) => <SharesCell {...params} />,
    },
    {
      field: "activityPrice",
      headerName: "Price",
      type: "number",
      width: 100,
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
      renderCell: (params) => <MoneyCell {...params} />,
      renderEditCell: renderTradeEditCell,
    },
    {
      // CAD per USD: the close on the trade's date, the rate typed, or the
      // one a typed amount works out to; blank for a CAD security, whose
      // rate is 1
      field: "activityConversionRate",
      headerName: "USD/CAD",
      type: "number",
      width: 115,
      editable: true,
      valueFormatter: blankIfNull((rate) => rate.toFixed(4)),
      renderCell: (params) => <RateCell {...params} />,
      renderEditCell: renderTradeEditCell,
    },
    {
      field: "activityAmount",
      headerName: "Amount (CAD)",
      type: "number",
      width: 120,
      editable: true,
      // A split has no cash, so no amount (a dash would read as missing)
      valueFormatter: (value, row) =>
        isSplit(row.activityType) ? "" : signedCadText(value),
      renderCell: (params) => <MoneyCell {...params} />,
      cellClassName: signClass,
      renderEditCell: renderTradeEditCell,
    },
    {
      field: "activityMemo",
      headerName: "Memo",
      flex: 1,
      minWidth: 125,
      editable: true,
    },
    {
      field: "activityBookingDate",
      headerName: "Settlement date",
      ...dateColumn,
    },
    {
      field: "activityNativeAmount",
      headerName: "Broker fill amount",
      type: "number",
      width: 150,
      editable: true,
      valueFormatter: ownCurrency,
      renderCell: (params) => <MoneyCell {...params} />,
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
