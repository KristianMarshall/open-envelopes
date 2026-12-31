import { expect, test } from "vitest";
import { moveMoneyDefaults } from "./moveMoney";

test("an overspent envelope asks for its shortfall", () => {
  expect(moveMoneyDefaults({ categoryID: 7, Balance: -640 }, 1000)).toEqual({
    fromCategoryID: 1,
    toCategoryID: 7,
    amount: "640",
  });
  expect(moveMoneyDefaults({ categoryID: 7, Balance: -12.3 }, 1000).amount).toBe(
    "12.3",
  );
});

test("Available to Budget doesn't cover itself: the source is left to pick", () => {
  expect(moveMoneyDefaults({ categoryID: 1, Balance: -250 }, -250)).toEqual({
    fromCategoryID: null,
    toCategoryID: 1,
    amount: "250",
  });
});

test("the source is left to pick when Available to Budget has less than the shortfall", () => {
  const from = (available) =>
    moveMoneyDefaults({ categoryID: 7, Balance: -640 }, available)
      .fromCategoryID;
  expect(from(640)).toBe(1);
  expect(from(639.99)).toBeNull();
  expect(from(-50)).toBeNull();
  // Without a shortfall it is only a start: the amount isn't known yet
  expect(
    moveMoneyDefaults({ categoryID: 7, Balance: 20 }, 0).fromCategoryID,
  ).toBe(1);
});

test("a full, empty or untouched envelope starts with no amount", () => {
  expect(moveMoneyDefaults({ categoryID: 3, Balance: 461.41 }, 1000).amount).toBe("");
  expect(moveMoneyDefaults({ categoryID: 3, Balance: 0 }, 1000).amount).toBe("");
  expect(moveMoneyDefaults({ categoryID: 3 }, 1000).amount).toBe("");
});
