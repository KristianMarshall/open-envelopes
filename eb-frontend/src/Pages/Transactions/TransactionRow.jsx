import { GridRow } from "#mui-x/dataGrid";

/**
 * The table's rows. One on another page of a section at the top (useTopRows.js)
 * has no height, and isn't rendered.
 */
export default function TransactionRow(props) {
  return props.rowHeight === 0 ? null : <GridRow {...props} />;
}
