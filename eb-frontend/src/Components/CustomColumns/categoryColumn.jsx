import { CategoryEditCell } from "../CustomEditCells";

export const categoryColumn = (categories) => ({
  width: 180,
  editable: true,
  type: "singleSelect",
  getOptionValue: (value) => value?.categoryID || "",
  getOptionLabel: (value) => value.categoryName,
  valueOptions: categories || [],
  renderEditCell: (params) => <CategoryEditCell {...params} />,
});
