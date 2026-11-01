// Premium Charts. Its entry point leaves out some Community exports that
// composed charts need (ChartsWrapper, ChartsContainer, ...), so add them back;
// every name the two entry points share is the same binding.
export * from "@mui/x-charts";
export * from "@mui/x-charts-premium";
export { ChartsDataProviderPremium as ChartsDataProvider } from "@mui/x-charts-premium";
