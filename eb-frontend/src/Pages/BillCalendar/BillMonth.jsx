// The month itself: MUI's calendar with a bill or payday per event
import { Box } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { DateTime } from "luxon";
import { EventCalendar } from "#mui-x/scheduler";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, formatMoneyNoCents } from "../../utils/common";

// Beside the list, which lines up with the days
export const WIDE_HEIGHT = 800;
export const TOOLBAR_HEIGHT = 48;

const VIEWS = ["month"];
const PREFERENCES = { isSidePanelOpen: false };
const MARKS = { paid: "✓ ", suggested: "✨ " };
// The dot in the dialog a tapped one opens
const COLOURS = { due: "orange", payday: "green" };

const shortMoney = (amount) =>
  Number.isInteger(amount) ? formatMoneyNoCents(amount) : formatMoney(amount);

const tint = (colour, strength) => ({
  backgroundColor: `${alpha(colour, strength)} !important`,
});

// `!important`: MUI's own event colours come from its palette per event
const monthSx = ({ palette }) => ({
  // Only the month view is used, and it has no side panel to open
  "& .MuiEventCalendar-headerToolbarStart button": { display: "none" },
  "& .MuiEventCalendar-mainPanel": { gap: 0 },
  // MUI hides the month's name on a phone
  "& .MuiEventCalendar-headerToolbarLabel": {
    display: "block !important",
    pl: 1,
  },
  "& .MuiEventCalendar-dayGridEventTitle": {
    display: "block !important",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  "& .bill": {
    border: "1px solid transparent",
    color: `${palette.text.primary} !important`,
  },
  "& .bill *": { color: "inherit !important" },
  "& .bill-paid": {
    ...tint(palette.text.primary, 0.07),
    color: `${palette.text.secondary} !important`,
  },
  "& .bill-due": tint(palette.warning.main, 0.25),
  "& .bill-suggested": {
    ...tint(palette.background.paper, 1),
    border: `1px dashed ${palette.text.disabled}`,
  },
  "& .bill-short": {
    ...tint(palette.error.main, 0.14),
    borderColor: palette.error.main,
  },
  "& .bill-payday": {
    ...tint(palette.success.main, 1),
    color: `${palette.success.contrastText} !important`,
  },
});

const AVAILABLE_TO_BUDGET = 1;

/** `bills` and `paydays` are billCalendar's (bills.js) */
export default function BillMonth({ bills, paydays, envelopes }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const isPhone = usePageMediaQuery("down", "sm");
  const isWide = usePageMediaQuery("up", "lg");
  const titleOf = (item) =>
    `${MARKS[item.state] ?? ""}${item.name} ${shortMoney(item.amount)}`;
  const events = [...paydays, ...bills].map((item) => ({
    id: item.id,
    // A phone's day is as wide as an amount; a tap says the rest
    title: isPhone
      ? formatMoneyNoCents(Math.round(item.amount))
      : titleOf(item),
    description: isPhone ? titleOf(item) : undefined,
    resource: String(item.categoryID ?? AVAILABLE_TO_BUDGET),
    color: item.short ? "red" : (COLOURS[item.state] ?? "grey"),
    start: item.date,
    // An all-day event ends the day after, or MUI throws
    end: DateTime.fromISO(item.date).plus({ days: 1 }).toISODate(),
    allDay: true,
    className: `bill bill-${item.state} ${item.short ? "bill-short" : ""}`,
  }));
  // What MUI calls a resource is the envelope here
  const resources = envelopes.map((one) => ({
    id: String(one.categoryID),
    title: one.categoryName,
  }));
  return (
    <Box
      sx={[
        {
          flex: isWide ? 1 : "none",
          minWidth: 0,
          height: isPhone ? 580 : isWide ? WIDE_HEIGHT : 640,
        },
        monthSx,
      ]}
    >
      <EventCalendar
        readOnly
        views={VIEWS}
        defaultView="month"
        preferencesMenuConfig={false}
        defaultPreferences={PREFERENCES}
        events={events}
        resources={resources}
      />
    </Box>
  );
}
