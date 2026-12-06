// The marks of an optional step in the checklist (GettingStarted.jsx): the
// circle that is a checkbox to cross the step off, and its title with the
// line through it. A step that is really done shows the filled tick and its
// circle can't be clicked.
import { Check, CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import { Box, Checkbox, Tooltip } from "@mui/material";

// The empty circle, with a faint tick that shows while the pointer is over
// the checkbox or the keyboard is on it (the checkbox's sx)
function EmptyCircle() {
  return (
    <Box component="span" sx={{ position: "relative", display: "inline-flex" }}>
      <RadioButtonUnchecked />
      <Check
        className="faint-tick"
        sx={{ position: "absolute", inset: 0, m: "auto", fontSize: 16, opacity: 0 }}
      />
    </Box>
  );
}

/**
 * The circle in front of an optional step's title.
 * @param {object} props
 * @param {string} props.title - the step's title, for the checkbox's name
 * @param {boolean} props.done - really done: a filled tick that can't be clicked
 * @param {boolean} props.crossedOff - the household crossed it off
 * @param {(crossedOff: boolean) => void} props.onChange
 */
export function CrossOffBox({ title, done, crossedOff, onChange }) {
  const checked = done || crossedOff;
  return (
    // The tooltip stays around a ticked box (with no text), so the box keeps
    // the keyboard's focus when it is ticked. To the left, so it doesn't
    // cover the open step's text (it flips when there's no room)
    <Tooltip title={checked ? "" : "Not interested? Cross it off"} placement="left" describeChild>
      <Checkbox
        checked={checked}
        disabled={done}
        onChange={(event) => onChange(event.target.checked)}
        icon={<EmptyCircle />}
        checkedIcon={<CheckCircle />}
        slotProps={{ input: { "aria-label": done ? `${title} (done)` : `Cross off ${title}` } }}
        sx={{
          // Over the step's icon spot (the title's button leaves it empty)
          position: "absolute",
          left: -6,
          top: 2,
          p: 0.75,
          // A done step's tick keeps its colour
          "&.Mui-disabled": { color: "primary.main" },
          "&:hover .faint-tick, &:has(input:focus-visible) .faint-tick": { opacity: 0.35 },
        }}
      />
    </Tooltip>
  );
}

/**
 * A step's title; crossed off, with a line through it that is drawn left to
 * right when `crossedOff` changes while it is on screen (a step already
 * crossed off has the line from the start, and the line isn't animated for
 * someone who prefers reduced motion).
 */
export function CrossedOut({ crossedOff, children }) {
  return (
    <Box
      component="span"
      sx={{
        backgroundImage: "linear-gradient(currentColor, currentColor)",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "0 55%",
        backgroundSize: crossedOff ? "100% 1px" : "0% 1px",
        transition: "background-size 0.6s ease-out",
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      }}
    >
      {children}
    </Box>
  );
}
