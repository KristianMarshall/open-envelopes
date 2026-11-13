import { shortDate } from "../../utils/common";

/**
 * The two lines of a transfer's list view card: where the money went ("From →
 * To"), then the date and the memo, if there is one.
 *
 * @param {object} row - The transfer
 * @param {object} categoryMap - The loader's envelopes, by ID
 * @returns {{ title: string, details: string }}
 */
export function transferCardText(row, categoryMap) {
  const name = (id) => categoryMap[id]?.categoryName || "Unknown envelope";
  return {
    title: `${name(row.fromCategoryID)} → ${name(row.toCategoryID)}`,
    details: [shortDate(row.catTranDate), row.catTranMemo]
      .filter(Boolean)
      .join(" · "),
  };
}
