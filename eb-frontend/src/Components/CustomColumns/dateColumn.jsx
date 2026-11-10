import { DateTime } from "luxon";
import { DateEditCell } from "../CustomEditCells";
import {
  DATE_DISPLAY_FORMAT,
  datePastedValueParser,
} from "./pastedValueParsers";

export const dateColumn = {
  type: "date",
  width: 150,
  editable: true,
  valueGetter: (value) => {
    if (!value) return value;
    if (DateTime.isDateTime(value)) return value;
    return DateTime.fromISO(value);
  },
  valueFormatter: (value) => {
    if (!value) return value;
    return value.toLocaleString(DATE_DISPLAY_FORMAT);
  },
  pastedValueParser: datePastedValueParser,
  renderEditCell: (params) => <DateEditCell {...params} />,
};
