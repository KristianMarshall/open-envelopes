import { CategoryEditCell } from "../CustomEditCells";

export const categoryColumn = (categoryMap) => ({
  width: 180,
  editable: true,
  valueFormatter: (params) => {
    return categoryMap[params.value]?.categoryName || "";
  },
  renderEditCell: (params) => <CategoryEditCell {...params} />,
});
