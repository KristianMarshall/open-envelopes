// Saved layouts in localStorage, one JSON object per table or chart. Nothing
// here throws: storage can be blocked or full (a private window), and then a
// layout just isn't remembered. The `v1` is the format: one that can't read
// the old layouts moves to `v2`, and everyone is back on the defaults.
const PREFIX = "savedLayout:v1:";

/** The saved object of a view, or null (nothing saved, or not readable) */
export function readSaved(id) {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + id));
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  }
}

/** Saves a view's object; an empty one removes it */
export function writeSaved(id, value) {
  try {
    if (Object.keys(value).length === 0) localStorage.removeItem(PREFIX + id);
    else localStorage.setItem(PREFIX + id, JSON.stringify(value));
  } catch {
    // Not saved: the change still applies until the page is reloaded
  }
}

export function removeSaved(id) {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Storage is blocked, so there is nothing to remove
  }
}

/** The IDs of the views with something saved */
export function savedIds() {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => key.slice(PREFIX.length));
  } catch {
    return [];
  }
}
