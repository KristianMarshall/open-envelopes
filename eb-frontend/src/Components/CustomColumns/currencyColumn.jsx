import { dataGridCurrency } from "../../utils/common";
import { CurrencyEditCell } from "../CustomEditCells";
import { MoneyCell } from "./MoneyCell";
import { currencyPastedValueParser } from "./pastedValueParsers";

export const currencyColumn = {
  width: 110,
  editable: true,
  type: "number",
  // Real, for copy, paste and export; the cell hides it in privacy mode
  valueFormatter: dataGridCurrency,
  renderCell: (params) => <MoneyCell {...params} />,
  pastedValueParser: currencyPastedValueParser,
  preProcessEditCellProps: (params) => {
    const hasError =
      isNaN(parseFloat(params.props.value)) || params.props.value === 0;
    return { ...params.props, error: hasError };
  },
  cellClassName: (params) => {
    if (params.value === null || params.value === 0) {
      return "";
    }
    return params.value < 0 ? "negative" : "positive";
  },
  renderEditCell: (params) => <CurrencyEditCell {...params} />,
};
