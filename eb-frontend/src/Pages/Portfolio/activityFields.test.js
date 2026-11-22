import { DateTime } from "luxon";
import { expect, test } from "vitest";
import {
  activityFromForm,
  formTradeAmount,
  signedAmount,
  tradeAmount,
  usesField,
} from "./activityFields";

test("a trade's amount is shares x price with the fee, times the rate", () => {
  const buy = { activityType: "buy", activityQuantity: 15, activityPrice: 32.37 };
  expect(tradeAmount(buy, 1)).toBe(-485.55);
  expect(tradeAmount({ ...buy, activityFee: 4.95 }, 1)).toBe(-490.5);
  const usd = { activityType: "buy", activityQuantity: 3, activityPrice: 140 };
  expect(tradeAmount(usd, 1.338304)).toBe(-562.09);
  const sale = { activityType: "sell", activityQuantity: 4, activityPrice: 145, activityFee: 5 };
  expect(tradeAmount(sale, 1.36071)).toBe(782.41);
  expect(tradeAmount({ ...usd, activityNativeAmount: 419.5 }, 1)).toBe(-419.5);
});

test("the sign follows the type", () => {
  expect(signedAmount("buy", 10)).toBe(-10);
  expect(signedAmount("withdrawal", 10)).toBe(-10);
  expect(signedAmount("sell", -10)).toBe(10);
  expect(signedAmount("deposit", 10)).toBe(10);
});

test("the dialog's preview waits for shares, price and a USD rate", () => {
  const fields = { activityType: "buy", activityQuantity: "3", activityPrice: "140" };
  expect(formTradeAmount(fields, "CAD")).toBe(-420);
  expect(formTradeAmount(fields, "USD")).toBeNull();
  expect(formTradeAmount({ ...fields, activityConversionRate: "1.338304" }, "USD")).toBe(-562.09);
  expect(formTradeAmount({ ...fields, activityPrice: "" }, "CAD")).toBeNull();
  expect(formTradeAmount({ ...fields, activityFee: "x" }, "CAD")).toBe(-420);
});

test("each type uses its own fields", () => {
  expect(usesField("buy", "activityConversionRate")).toBe(true);
  expect(usesField("dividend", "activityQuantity")).toBe(false);
  expect(usesField("dividend", "securityID")).toBe(true);
  expect(usesField("deposit", "securityID")).toBe(false);
  expect(usesField("withdrawal", "activityAmount")).toBe(true);
});

test("the form's row: a typed amount is signed, an empty trade amount is null", () => {
  const security = { securityID: 2, securityCurrency: "USD" };
  const form = {
    portfolioAccountID: 1,
    activityType: "withdrawal",
    activityDate: DateTime.fromISO("2022-12-01"),
    activityAmount: "250",
    activityQuantity: "5",
  };
  const withdrawal = activityFromForm(form, null);
  expect(withdrawal).toMatchObject({ activityAmount: -250, securityID: null, activityQuantity: null });

  const buy = activityFromForm(
    { ...form, activityType: "buy", activityAmount: "", activityPrice: "140" },
    security,
  );
  expect(buy).toMatchObject({ activityAmount: null, securityID: 2, activityQuantity: 5, activityPrice: 140 });
  expect(() => activityFromForm({ ...form, activityAmount: "abc" }, null)).toThrow("Amount must be a number.");
});
