import { CategoryEditCell } from "../CustomEditCells";
import { optionPastedValueParser } from "./pastedValueParsers";

export const categoryColumn = (categories) => ({
  width: 180,
  editable: true,
  type: "singleSelect",
  getOptionValue: (value) => value?.categoryID || "",
  getOptionLabel: (value) => value.categoryName,
  valueOptions: categories || [],
  pastedValueParser: optionPastedValueParser({
    options: categories,
    idField: "categoryID",
    nameField: "categoryName",
    required: true,
    isAvailable: (category) => category.categoryDeleted !== 1,
  }),
  renderEditCell: (params) => <CategoryEditCell {...params} />,
});
