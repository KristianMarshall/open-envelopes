import { afterEach, expect, test } from "vitest";
import { budgetCardText } from "./budgetCardText";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

const lookups = {
  groupNames: new Map([[3, "Housing"]]),
  timeOptions: new Map([
    [1, { timeOpName: "Monthly", timeOpLength: 12 }],
    [2, { timeOpName: "Weekly", timeOpLength: 52 }],
  ]),
  monthlyTimeOpID: 1,
};
const row = {
  categoryName: "Rent",
  categoryBudget: 1000,
  catGroupID: 3,
  timeOpID: 1,
  categoryHidden: false,
};

test("a monthly envelope shows its budget, group and frequency", () => {
  expect(budgetCardText(row, lookups)).toEqual({
    title: "Rent",
    amount: "$1,000.00",
    details: "Housing · Monthly",
  });
});

test("another frequency shows the monthly amount and the budget per period", () => {
  const text = budgetCardText(
    { ...row, categoryBudget: 100, timeOpID: 2 },
    lookups,
  );
  expect(text.amount).toBe("$433.33");
  expect(text.details).toBe("Housing · Weekly $100.00");
});

test("in privacy mode the monthly amount and the budget per period are hidden", () => {
  setPrivate(true);
  const text = budgetCardText(
    { ...row, categoryBudget: 100, timeOpID: 2 },
    lookups,
  );
  expect(text.amount).toBe("$••••");
  expect(text.details).toBe("Housing · Weekly $••••");
});

test("no frequency counts as monthly, and hidden is said", () => {
  const text = budgetCardText(
    { ...row, timeOpID: null, categoryHidden: true },
    lookups,
  );
  expect(text.details).toBe("Housing · Monthly · Hidden");
});

test("an unknown group is said", () => {
  expect(budgetCardText({ ...row, catGroupID: 9 }, lookups).details).toBe(
    "No group · Monthly",
  );
});
