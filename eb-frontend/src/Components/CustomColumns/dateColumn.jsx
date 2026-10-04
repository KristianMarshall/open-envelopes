import { DateTime } from "luxon";
import { DateEditCell } from "../CustomEditCells";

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
    return value.toLocaleString({
      weekday: "short",
      month: "short",
      day: "2-digit",
      year: "numeric",
    });
  },
  renderEditCell: (params) => <DateEditCell {...params} />,
};
