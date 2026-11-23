// The activity grid's Date cell while a row is edited: a date and time for a
// buy or sell, a date for the other types. It follows the row's Type as that
// is edited.
import {
  gridEditRowsStateSelector,
  useGridApiContext,
  useGridSelector,
} from "#mui-x/dataGrid";
import { DesktopDateTimePicker } from "#mui-x/datePickers";
import { DateEditCell } from "../../Components/CustomEditCells";
import { isTrade } from "./activityFields";

const TradeDateTimePicker = (props) => <DesktopDateTimePicker ampm {...props} />;

export default function ActivityDateEditCell(props) {
  const apiRef = useGridApiContext();
  const editRows = useGridSelector(apiRef, gridEditRowsStateSelector);
  const type = editRows[props.id]?.activityType?.value;
  return isTrade(type) ? (
    <DateEditCell {...props} Picker={TradeDateTimePicker} />
  ) : (
    <DateEditCell {...props} />
  );
}
