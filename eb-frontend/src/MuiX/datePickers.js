import { Settings } from "luxon";

// Pro Date and Time Pickers (the Premium plan includes Pro). The Pro package
// re-exports everything in the Community one and adds the range pickers.
export * from "@mui/x-date-pickers-pro";
export { AdapterLuxon } from "@mui/x-date-pickers-pro/AdapterLuxon";

// The pickers use the "en-gb" locale (MainLayout) for its dd/mm/yyyy dates,
// whose weeks start on Monday. Calendars start on Sunday instead: AdapterLuxon
// takes the start of a week from Luxon's locale week settings, and these
// replace the locale's
Settings.defaultWeekSettings = { firstDay: 7, minimalDays: 1, weekend: [6, 7] };
