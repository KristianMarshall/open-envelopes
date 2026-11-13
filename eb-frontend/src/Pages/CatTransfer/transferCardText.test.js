import { expect, test } from "vitest";
import { transferCardText } from "./transferCardText";
import { shortDate } from "../../utils/common";

const categoryMap = {
  1: { categoryName: "Available to Budget" },
  3: { categoryName: "Rent" },
};
const row = {
  catTranDate: "2022-12-05",
  fromCategoryID: 1,
  toCategoryID: 3,
  catTranMemo: "Auto Transfer 1",
};
const date = shortDate("2022-12-05");

test("the title says where the money went, the details when and why", () => {
  expect(transferCardText(row, categoryMap)).toEqual({
    title: "Available to Budget → Rent",
    details: `${date} · Auto Transfer 1`,
  });
});

test("without a memo the details are the date", () => {
  for (const catTranMemo of [null, undefined, ""])
    expect(transferCardText({ ...row, catTranMemo }, categoryMap).details).toBe(
      date,
    );
});

test("an envelope that can't be found is named as unknown", () => {
  expect(
    transferCardText({ ...row, toCategoryID: 404 }, categoryMap).title,
  ).toBe("Available to Budget → Unknown envelope");
});
