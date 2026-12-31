// App versions ("2.28.0"): whether the newest published one (GET /api/updates,
// in the main loader) is higher than the one running, for the sidebar's
// update notice (Components/Sidebar/UpdateNotice.jsx).

function versionParts(text) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(text ?? "");
  return match ? match.slice(1).map(Number) : null;
}

/** Whether `latest` is a higher version than `current`; false when either isn't one */
export function isNewerVersion(latest, current) {
  const [x, y] = [versionParts(latest), versionParts(current)];
  if (!x || !y) return false;
  const i = x.findIndex((part, index) => part !== y[index]);
  return i !== -1 && x[i] > y[i];
}
