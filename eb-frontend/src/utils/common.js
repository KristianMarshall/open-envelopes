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

/**
 * Pads an array of data with null values to fill in missing dates. The array is expected to be sorted in descending order by date.
 * @param {Array<Object>} data - An array of objects to be padded. one object for each date that has data.
 * @param {string} dateKey - The key representing the date in each data object.
 * @param {DateTime} endDay - The end date for padding.
 * @param {Object} luxonLength - The length of time to pad, specified in Luxon format. defaults to { months: 12 }.
 * @returns {Array<Object>} - The padded array of data.
 */
export const padDateArray = (
  data,
  dateKey,
  endDay,
  luxonLength = { months: 12 }
) => {
  let dataIndex = 0;
  let paddedData = [];

  // Iterate over the specified length of time
  for (
    let currentDate = endDay;
    currentDate > endDay.minus(luxonLength);
    // Increment the date by one day, month, or year based on the length of time specified
    currentDate = currentDate.minus({ [Object.keys(luxonLength)[0]]: 1 })
  ) {
    //create blank padding data
    let paddingData = {};
    for (let key in data[0] || { [dateKey]: null }) {
      if (key === dateKey) paddingData[key] = currentDate;
      else paddingData[key] = null;
    }

    //if there is no more data to iterate over, push padding data
    if (dataIndex < data.length) {
      //TODO: need to check if date is > (or <) currentDate and increment index until it is not
      //and it only works if there is only one data point per date

      //Format the date to a DateTime object
      const formattedData = {
        ...data[dataIndex],
        [dateKey]: data[dataIndex]?.[dateKey]
          ? DateTime.fromISO(data[dataIndex]?.[dateKey])
          : undefined,
      };

      //push the formatted data if the date matches the current date and increase index, otherwise push padding data
      if (formattedData[dateKey].equals(currentDate)) {
        paddedData.push(formattedData);
        dataIndex++;
      } else paddedData.push(paddingData);
    } else paddedData.push(paddingData);
  }

  paddedData = paddedData.reverse();

  return paddedData;
};
