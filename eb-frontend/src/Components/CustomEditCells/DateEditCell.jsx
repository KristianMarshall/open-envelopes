import { DesktopDatePicker } from "#mui-x/datePickers";
import { useGridApiContext } from "#mui-x/dataGrid";
import { useEffect, useRef } from "react";

// `Picker` replaces the date picker (the Portfolio's trades use a date and time)
export function DateEditCell({
  id,
  value,
  field,
  hasFocus,
  Picker = DesktopDatePicker,
}) {
  const apiRef = useGridApiContext();
  const sectionListRef = useRef(null);

  useEffect(() => {
    if (hasFocus) sectionListRef.current?.getSectionContent(0)?.focus();
  }, [hasFocus]);

  const handleChange = async (value) => {
    await apiRef.current.setEditCellValue({
      id,
      field,
      value,
    });
  };

  return (
    <Picker
      value={value || null}
      onChange={handleChange}
      slotProps={{
        field: {
          sectionListRef,
        },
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
