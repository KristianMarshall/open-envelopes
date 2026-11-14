import { shortDate } from "../../utils/common";

/**
 * The two lines of a Net Worth entry's list view card: the asset or liability
 * (title), then the date and the memo, if there is one.
 *
 * @param {object} row - The entry
 * @param {object} netWorthCategoryMap - The loader's items, by ID
 * @returns {{ title: string, details: string }}
 */
export function netWorthCardText(row, netWorthCategoryMap) {
  return {
    title:
      netWorthCategoryMap[row.netWorthCatID]?.netWorthCatName || "Unknown item",
    details: [shortDate(row.netWorthDate), row.netWorthMemo]
      .filter(Boolean)
      .join(" · "),
  };
}
