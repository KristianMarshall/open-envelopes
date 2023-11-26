const rotateArray = (arr, count) => {
  const len = arr.length;
  arr.push(...arr.splice(0, ((-count % len) + len) % len));
  return arr;
};

module.exports = {
  rotateArray,
};
