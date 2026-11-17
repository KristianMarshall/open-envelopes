import { shortDate } from "../../utils/common";

/**
 * The two lines of a transfer's list view card: the envelope the money went
 * to, then the date, where it came from and the memo, if there is one. (Most
 * transfers come from Available to Budget, so leading with it would cut off
 * the destination on a phone.)
 *
 * @param {object} row - The transfer
 * @param {object} categoryMap - The loader's envelopes, by ID
 * @returns {{ title: string, details: string }}
 */
export function transferCardText(row, categoryMap) {
  const name = (id) => categoryMap[id]?.categoryName || "Unknown envelope";
  return {
    title: name(row.toCategoryID),
    details: [
      shortDate(row.catTranDate),
      `From ${name(row.fromCategoryID)}`,
      row.catTranMemo,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
