// A name column's editor (Budget Config's envelopes and groups, Settings >
// Accounts): MUI's text editor, but a row just added (`newRow`) has its name
// selected as it takes the focus, so typing replaces "New Envelope" rather
// than adding to it, as in a fresh cell. An existing row keeps the caret at
// the end. Use it as the column's `renderEditCell`.
import { GridEditInputCell } from "#mui-x/dataGrid";

const selectAll = (event) => event.target.select();

export function NameEditCell(params) {
  return <GridEditInputCell {...params} onFocus={params.row.newRow ? selectAll : undefined} />;
}
