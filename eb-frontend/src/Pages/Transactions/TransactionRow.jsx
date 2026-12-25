import { GridRow } from "#mui-x/dataGrid";

/**
 * The table's rows. A hidden one (useTopRows.js: upcoming, or on another page of
 * a section at the top) has no height, and isn't rendered.
 */
export default function TransactionRow(props) {
  return props.rowHeight === 0 ? null : <GridRow {...props} />;
}
