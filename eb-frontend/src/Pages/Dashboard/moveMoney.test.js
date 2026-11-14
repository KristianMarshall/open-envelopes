import { expect, test } from "vitest";
import { moveMoneyDefaults } from "./moveMoney";

test("an overspent envelope asks for its shortfall", () => {
  expect(moveMoneyDefaults({ categoryID: 7, Balance: -640 })).toEqual({
    toCategoryID: 7,
    amount: "640",
  });
  expect(moveMoneyDefaults({ categoryID: 7, Balance: -12.3 }).amount).toBe(
    "12.3",
  );
});

test("a full, empty or untouched envelope starts with no amount", () => {
  expect(moveMoneyDefaults({ categoryID: 3, Balance: 461.41 }).amount).toBe("");
  expect(moveMoneyDefaults({ categoryID: 3, Balance: 0 }).amount).toBe("");
  expect(moveMoneyDefaults({ categoryID: 3 }).amount).toBe("");
});
