import { DesktopDatePicker } from "@mui/x-date-pickers/DesktopDatePicker";
import { useGridApiContext } from "@mui/x-data-grid";
import { DateTime } from "luxon";
import { useEffect } from "react";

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
