// The place in a bank's description: "CORNER COFFEE #1234 TORONTO" and
// "Corner Coffee #88 Toronto" are the same one. Pure.

/** The description without its numbers, as it is shown */
export const placeLabel = (text) =>
  text
    .replace(/\S*\d\S*/g, " ")
    .replace(/[*#_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || text;

/** The same for two descriptions of one place; empty for an empty one */
export const placeKey = (text) =>
  placeLabel(text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
