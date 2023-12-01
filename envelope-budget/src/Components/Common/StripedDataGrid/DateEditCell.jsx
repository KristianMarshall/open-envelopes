import { DesktopDatePicker } from "@mui/x-date-pickers/DesktopDatePicker";
import { useGridApiContext } from "@mui/x-data-grid";
import { DateTime } from "luxon";
import { useEffect } from "react";

//TODO: move to a better place
export const dateEditColumn = {
  width: 145,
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

export function DateEditCell(props) {
  const { id, value, field } = props;
  const apiRef = useGridApiContext();

  const handleChange = async (value) => {
    await apiRef.current.setEditCellValue({
      id,
      field,
      value,
    });
  };

  useEffect(() => {
    if (!value) handleChange(DateTime.now());
  }, [value]);

  return (
    <DesktopDatePicker
      label="Controlled picker"
      value={value}
      onChange={handleChange}
    />
  );
}
