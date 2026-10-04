import { DesktopDatePicker } from "@mui/x-date-pickers/DesktopDatePicker";
import { useGridApiContext } from "@mui/x-data-grid";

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

  return (
    <DesktopDatePicker
      value={value || null}
      onChange={handleChange}
      slotProps={{
        textField: {
          variant: "standard",
          size: "small",
          fullWidth: true,
          slotProps: {
            input: { disableUnderline: true },
            htmlInput: { "aria-label": "Date" },
          },
        },
      }}
      sx={{
        width: 1,
        "& .MuiPickersSectionList-root": {
          paddingLeft: "9px",
          paddingTop: "5px",
        },
      }}
    />
  );
}
