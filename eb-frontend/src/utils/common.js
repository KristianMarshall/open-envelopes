import { DateTime } from "luxon";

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

export const getCurrencyColour = (value) => {
  switch (true) {
    case value > 0:
      return "success.light";
    case value < 0:
      return "error.light";
    default:
      return undefined;
  }
};

/**
 * Builds a map from an array of objects using a specified key.
 *
 * @param {Array} array - The array of objects.
 * @param {string} key - The key to use for mapping.
 * @returns {Object} - The map object.
 */
export const buildMap = (array, key) => {
  const map = {};
  array.forEach((item) => {
    map[item[key]] = item;
  });
  return map;
};

/**
 * Does a shallow check to see if two rows are equal. while being aware of DateTime objects.
 *
 * @param {Object} row1 - The first row to compare.
 * @param {Object} row2 - The second row to compare.
 * @returns {boolean} Returns true if the rows are equal, otherwise returns false.
 */
export const equalRow = (row1, row2) => {
  for (const key in row1) {
    if (row1[key] instanceof DateTime || row2[key] instanceof DateTime) {
      const row1Date =
        row1[key] instanceof DateTime ? row1[key].toISO() : row1[key];
      const row2Date =
        row2[key] instanceof DateTime ? row2[key].toISO() : row2[key];
      if (row1Date.split("T")[0] !== row2Date.split("T")[0]) return false;
    } else {
      if (row1[key] !== row2[key]) return false;
    }
  }
  return true;
};
