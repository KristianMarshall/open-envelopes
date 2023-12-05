export const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

export const currencyFormatterNoCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
});

export const dataGridCurrency = (params) => {
  const value = currencyFormatter.format(params.value);
  return params.value === undefined ? params.value : value;
};

export const buildMap = (array, key) => {
  const map = {};
  array.forEach((item) => {
    map[item[key]] = item;
  });
  return map;
};
