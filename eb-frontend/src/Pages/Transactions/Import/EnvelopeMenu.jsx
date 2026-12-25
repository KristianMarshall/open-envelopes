import {
  Autocomplete,
  Box,
  Popover,
  TextField,
  useMediaQuery,
} from "@mui/material";
import useEnvelopeOptions from "../../../Components/useEnvelopeOptions";

/**
 * Every open envelope in its group, with a search, to pick one from. One menu
 * serves a whole screen: `anchorEl` is the button that opened it. Mount it
 * only while it is open, so each search starts empty.
 */
export default function EnvelopeMenu({
  anchorEl,
  categories,
  categoryGroupMap,
  selected,
  onPick,
  onClose,
}) {
  const envelopeOptions = useEnvelopeOptions(categoryGroupMap);
  const options = categories.filter((category) => !category.categoryDeleted);
  // A touch keyboard would cover a menu beside its button, so there it is at
  // the top of the screen, and the keyboard waits until the search is tapped
  const isTouch = useMediaQuery("(pointer: coarse)");
  const position = isTouch
    ? {
        anchorReference: "anchorPosition",
        anchorPosition: { top: 16, left: window.innerWidth / 2 },
        transformOrigin: { vertical: "top", horizontal: "center" },
      }
    : {
        anchorEl,
        anchorOrigin: { vertical: "bottom", horizontal: "left" },
      };
  return (
    <Popover
      open
      onClose={onClose}
      {...position}
      slotProps={{
        paper: {
          role: "dialog",
          "aria-label": "Choose an envelope",
          sx: { width: 360 },
        },
      }}
    >
      <Autocomplete
        {...envelopeOptions}
        open
        autoHighlight
        disableClearable
        forcePopupIcon={false}
        options={options}
        value={options.find(({ categoryID }) => categoryID === selected) ?? null}
        // The search starts empty, not with the envelope picked already
        renderValue={() => null}
        onChange={(_event, option) => onPick(option.categoryID)}
        // Also called for a tap on the empty search ("toggleInput") and when it
        // loses the focus ("blur"), which mustn't close the menu
        onClose={(_event, reason) =>
          ["escape", "selectOption"].includes(reason) && onClose()
        }
        noOptionsText="No envelope has that name"
        slots={{ popper: ListBelow }}
        slotProps={{
          paper: { elevation: 0, square: true },
          listbox: { sx: { maxHeight: "min(360px, 40vh)" } },
        }}
        renderInput={(params) => (
          <Box sx={{ p: 1.5 }}>
            <TextField
              {...params}
              autoFocus={!isTouch}
              placeholder="Search envelopes"
              size="small"
              slotProps={{
                ...params.slotProps,
                htmlInput: {
                  ...params.slotProps.htmlInput,
                  "aria-label": "Search envelopes",
                },
              }}
            />
          </Box>
        )}
      />
    </Popover>
  );
}

// The Autocomplete's list, in the menu under the search instead of floating
function ListBelow({ children }) {
  return <div>{children}</div>;
}
