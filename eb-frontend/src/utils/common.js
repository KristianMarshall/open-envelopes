import { DateTime } from "luxon";
import { isPrivate } from "../Privacy/privacyMode";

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

/**
 * Short dollar amounts for chart axes: $0, $600k, $1.2M, -$400k. Whole
 * dollars below a thousand; one decimal at most, dropped when it is zero.
 */
export const compactCurrencyFormatter = (value) => {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const short = (amount, suffix) =>
    `${sign}$${Number(amount.toFixed(1))}${suffix}`;
  if (abs >= 1_000_000) return short(abs / 1_000_000, "M");
  if (abs >= 1_000) return short(abs / 1_000, "k");
  return `${abs === 0 ? "" : sign}$${Math.round(abs)}`;
};

/** What an amount shows while privacy mode is on: always the same width */
export const HIDDEN_AMOUNT = "$••••";

// The money text a page shows: the real amount, or HIDDEN_AMOUNT while
// privacy mode is on (`Privacy/privacyMode.js`). A component that calls them
// also calls `usePrivacyMode()`, so it re-renders when the switch flips.
// Values that must stay real (a grid's valueFormatter, which copy, paste,
// export and the assistant read; edit fields) use the formatters above.
const unlessPrivate = (format) => (value) =>
  isPrivate() ? HIDDEN_AMOUNT : format(value);

/** "$1,234.56" */
export const formatMoney = unlessPrivate((value) =>
  currencyFormatter.format(value),
);
/** "$1,234" (cents only when there are some) */
export const formatMoneyNoCents = unlessPrivate((value) =>
  currencyFormatterNoCents.format(value),
);

const hiddenAmount = () => HIDDEN_AMOUNT;
/**
 * A chart's money axis labels ("$1.2k"), or HIDDEN_AMOUNT while `hidden`
 * (the chart's `usePrivacyMode()`). MUI caches an axis's tick labels by its
 * formatter, so this is a different function in each state, where a
 * formatter that only read the switch would keep the old labels.
 */
export const moneyAxisFormatter = (hidden) =>
  hidden ? hiddenAmount : compactCurrencyFormatter;

/**
 * A date as a short label ("Dec 19"), with the year when it isn't this year's.
 *
 * @param {DateTime|string} value - A Luxon date or an ISO date string
 * @returns {string} The label, or "" for an invalid date
 */
export function shortDate(value) {
  // A date from the date picker carries the picker's locale (en-gb), which
  // would write "18 Dec"; every label uses the browser's
  const date = (
    DateTime.isDateTime(value) ? value : DateTime.fromISO(value)
  ).setLocale(DateTime.now().locale);
  if (!date.isValid) return "";
  return date.toLocaleString(
    date.year === DateTime.now().year
      ? { month: "short", day: "numeric" }
      : { month: "short", day: "numeric", year: "numeric" },
  );
}

export const dataGridCurrency =(value) => {
  if (value === undefined || value === null) return value;
  return currencyFormatter.format(value);
};

/** "$934.40 left", or "$6.88 over" for an overspent envelope */
export const leftText = (balance) =>
  balance < 0
    ? `${formatMoney(-balance)} over`
    : `${formatMoney(balance)} left`;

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
 * An envelope's budget as a monthly amount. The budget is for the period its
 * Frequency names (`timeOpLength` periods a year: Yearly 1, Weekly 52, ...);
 * no frequency means monthly. Rounded to cents like the backend's Got Paid.
 *
 * @param {number|string} budget - The budget, for one period
 * @param {number|null|undefined} timeOpLength - Periods per year
 * @returns {number} The monthly equivalent
 */
export const monthlyBudget = (budget, timeOpLength) =>
  Math.round(((Number(budget) || 0) * (timeOpLength ?? 12) * 100) / 12) / 100;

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

/**
 * Combines the properties of an object into a new object, using a specified combine key and ID key.
 * resulting in a new object with keys that are a combination of the original keys and the ID.
 *
 * @param {Object} obj - The object to combine.
 * @param {string} idKey - The key representing the ID of the object.
 * @param {Array<string>} [avoidKeys=[]] - the keys to avoid combining.
 * @param {Object} [initObj={}] - The initial object to combine the properties into.
 * @returns {Object} - The combined object.
 *
 * @example
 * const obj = {
 *   name: 'John',
 *   age: 30,
 *   id: 123
 * };
 *
 * const combinedObj = combineObject(obj, 'id');
 * // combinedObj = { name_123: 'John', age_123: 30 }
 */
export function combineObject(obj, idKey, avoidKeys = [], initObj = {}) {
  for (const key in obj) {
    if (![...avoidKeys, idKey].includes(key)) {
      initObj[`${key}_${obj[idKey]}`] = obj[key];
    }
  }
  return initObj;
}

/**
 * Combines common objects in an array based on a specified combine key and ID key. Works nicely for combining data for charts.
 *
 * @param {Array} array - The array of objects to combine.
 * @param {string} combineKey - The key to combine the objects on.
 * @param {string} idKey - The key to identify the property's of the object once combined.
 * @returns {Array} - The array of combined objects.
 *
 * @example
 * const data = [
 *   { id: 1, name: 'John', age: 25, department: 'HR' },
 *   { id: 2, name: 'Jane', age: 30, department: 'HR'},
 *   { id: 3, name: 'Anthony', age: 35, department: 'IT' },
 *   { id: 4, name: 'Jake', age: 22, department: 'IT'}
 * ];
 *
 * const combinedData = combineCommonObjects(data, 'department', 'id');
 * // combinedData = [
 * //   { name_1: 'John', age_1: 25, name_2: 'Jane', age_2: 30, department: 'HR' },
 * //   { name_3: 'Anthony', age_3: 35, name_4: 'Jake', age_4: 22, department: 'IT' }
 * // ]
 */
export function combineCommonObjects(array, combineKey, idKey) {
  let lastObj = null;

  return array.reduce((acc, obj) => {
    if (lastObj && lastObj[combineKey] === obj[combineKey]) {
      combineObject(obj, idKey, [combineKey], lastObj);
    } else {
      const newObj = combineObject(obj, idKey, [combineKey]);
      lastObj = { ...newObj, [combineKey]: obj[combineKey] };
      acc.push(lastObj);
    }
    return acc;
  }, []);
}

export function updateSearchParamsNoNavigation(queryKey, queryValue) {
  const currentSearchParams = new URLSearchParams(window.location.search);
  const oldQuery = currentSearchParams.get(queryKey) ?? "";
  if (queryValue === oldQuery) return;

  if (queryValue) {
    currentSearchParams.set(queryKey, queryValue);
  } else {
    currentSearchParams.delete(queryKey);
  }
  const newUrl = [window.location.pathname, currentSearchParams.toString()]
    .filter(Boolean)
    .join("?");
  window.history.replaceState(null, "", newUrl);
}

/**
 * Removes a function from an array of functions.
 *
 * @param {Array<Function>} array - The array of functions.
 * @param {Function} func - The function to remove.
 * @returns {Array<Function>} - The array of functions with the specified function removed.
 */
export function removeFunctionFromArray(array, func) {
  return array.filter((item) => item !== func);
}
