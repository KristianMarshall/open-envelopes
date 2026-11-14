import { expect, test } from "vitest";
import { netWorthCardText } from "./netWorthCardText";
import { shortDate } from "../../utils/common";

const netWorthCategoryMap = {
  1: { netWorthCatName: "Home" },
  2: { netWorthCatName: "Mortgage" },
};
const row = {
  netWorthDate: "2022-12-15",
  netWorthCatID: 1,
  netWorthMemo: "Appraisal",
};
const date = shortDate("2022-12-15");

test("the title is the item, the details the date and the memo", () => {
  expect(netWorthCardText(row, netWorthCategoryMap)).toEqual({
    title: "Home",
    details: `${date} · Appraisal`,
  });
});

test("without a memo the details are the date", () => {
  for (const netWorthMemo of [null, undefined, ""])
    expect(
      netWorthCardText({ ...row, netWorthMemo }, netWorthCategoryMap).details,
    ).toBe(date);
});

test("an item that can't be found is named as unknown", () => {
  expect(
    netWorthCardText({ ...row, netWorthCatID: 404 }, netWorthCategoryMap).title,
  ).toBe("Unknown item");
});
