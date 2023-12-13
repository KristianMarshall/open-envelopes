import { DateTime } from "luxon";
import { DateEditCell } from "../CustomEditCells";

export const dateColumn = {
  type: "date",
  width: 150,
  editable: true,
  valueGetter: (params) => {
    if (!params.value) return params.value;
    return DateTime.fromISO(params.value);
  },
  valueFormatter: (params) => {
    if (!params.value) return params.value;
    return params.value.toLocaleString({
      weekday: "short",
      month: "short",
      day: "2-digit",
      year: "numeric",
    });
  },
  renderEditCell: (params) => <DateEditCell {...params} />,
};
