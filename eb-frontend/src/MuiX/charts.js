// Premium Charts. Its entry point leaves out some Community exports that
// composed charts need (ChartsWrapper, ChartsContainer, ...), so add them back;
// every name the two entry points share is the same binding.
//
// ChartsDataProvider stays the Community one on purpose. Premium's own
// (ChartsDataProviderPremium) drops the keyboard navigation plugin from its
// defaults, which removes the chart's keyboard focus and screen reader
// announcements. Use the Premium components by name where a chart needs one.
export * from "@mui/x-charts";
export * from "@mui/x-charts-premium";
