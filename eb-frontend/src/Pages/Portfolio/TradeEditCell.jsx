// The activity grid's edit cell for a trade's amount, rate and fee. While a
// row is edited inline, the amount and its counterpart (the rate for a USD
// security, the fee for a CAD one) follow each other, like a spreadsheet:
// changing the shares, price, fee, rate or fill shows the amount they work
// out to, and typing the amount shows the rate or fee. Whichever of the two
// was typed last wins; `typedFields` (the grid's) records when each was
// typed, and the grid saves only that one, leaving the other to the server.
//
// It follows MUI's linked-fields pattern: the cell reads the row's edit
// values and sets its own with `setEditCellValue`. (A
// `preProcessEditCellProps` on these columns would keep the row's other
// cells "processing" for a moment after every change, and MUI ignores Enter
// while a cell is processing.)
import { useEffect } from "react";
import {
  GridEditInputCell,
  gridEditRowsStateSelector,
  gridRowSelector,
  useGridApiContext,
  useGridSelector,
} from "#mui-x/dataGrid";
import { followingValue, isTrade } from "./activityFields";

/**
 * `typedFields` maps a row ID to `{ [field]: time typed }` for this edit;
 * `currencyOf(securityID)` gives a security's currency.
 */
export default function TradeEditCell({ typedFields, currencyOf, ...params }) {
  const { id, field, value } = params;
  const apiRef = useGridApiContext();
  // The row as it was before the edit, and its edited values
  const original = useGridSelector(apiRef, gridRowSelector, id);
  const editRow = useGridSelector(apiRef, gridEditRowsStateSelector)[id];
  const values = { ...original };
  for (const [name, props] of Object.entries(editRow ?? {}))
    values[name] = props.value;
  const following = followingValue(
    field,
    values,
    original,
    currencyOf(values.securityID),
    typedFields.get(id),
  );

  useEffect(() => {
    if (following !== undefined && following !== (value ?? null))
      apiRef.current.setEditCellValue({ id, field, value: following });
  }, [apiRef, id, field, value, following]);

  return (
    <GridEditInputCell
      {...params}
      placeholder={
        field === "activityAmount" && isTrade(values.activityType)
          ? "Worked out on save"
          : undefined
      }
      onValueChange={() =>
        typedFields.set(id, {
          ...typedFields.get(id),
          [field]: performance.now(),
        })
      }
    />
  );
}
