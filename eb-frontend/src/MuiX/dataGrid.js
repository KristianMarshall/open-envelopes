// Premium Data Grid. Premium's own `DataGrid` export is a stub that throws, so
// the real grid is exported under the plain name.
export * from "@mui/x-data-grid-premium";
export { DataGridPremium as DataGrid } from "@mui/x-data-grid-premium";
// Formula feature (read once at mount by the grid's `featureDependencies` prop)
export { formulaFeature, GRID_FORMULA_FUNCTIONS } from "@mui/x-data-grid-premium/formula";
