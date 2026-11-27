// App versions ("2.28.0") as the published images are tagged: the update
// check (Services/updateCheck.service.js) takes the highest of an image's tags.

/** The parts of a version as numbers, or null for any other text ("latest") */
function versionParts(text) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(text);
  return match ? match.slice(1).map(Number) : null;
}

/** Above 0 when version a is higher than b, below 0 when lower, else 0 */
function compareVersions(a, b) {
  const [x, y] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** The highest version among the tags, or null when none is one */
function highestVersion(tags) {
  let highest = null;
  for (const tag of tags) {
    if (versionParts(tag) && (highest === null || compareVersions(tag, highest) > 0)) highest = tag;
  }
  return highest;
}

module.exports = { compareVersions, highestVersion };
