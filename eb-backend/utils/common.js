const rotateArray = (arr, count) => {
  const len = arr.length;
  arr.push(...arr.splice(0, ((-count % len) + len) % len));
  return arr;
};

/**
 * Reads a boolean from a request body. MySQL booleans come back as 0 and 1,
 * so those count too.
 *
 * @param {*} value
 * @returns {boolean|undefined} undefined when the value isn't a boolean
 */
const toBoolean = (value) => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  return undefined;
};

module.exports = {
  rotateArray,
  toBoolean,
};
