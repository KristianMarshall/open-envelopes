export const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

export const calcTableWidth = (columns) => {
  return columns.reduce((sum, column) => column.width + sum + 1, 0) + "px";
};
