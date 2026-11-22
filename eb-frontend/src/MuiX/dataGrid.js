// Premium Data Grid. Premium's own `DataGrid` export is a stub that throws, so
// the real grid is exported under the plain name.
export * from "@mui/x-data-grid-premium";
export { DataGridPremium as DataGrid } from "@mui/x-data-grid-premium";
// The formula feature is injected through `featureDependencies` (see
// BudgetSettings): importing it from here keeps it out of grids that don't
// use formulas. `FormulaBar` is its Excel-like editing bar.
export {
  formulaFeature,
  FormulaBar,
  GRID_FORMULA_FUNCTIONS,
} from "@mui/x-data-grid-premium/formula";
