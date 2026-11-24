import { DateTime } from "luxon";
import { expect, test } from "vitest";
import {
  activityFromForm,
  counterpartOf,
  feeFromAmount,
  followerOf,
  followingValue,
  formCounterpart,
  formTradeAmount,
  parseSplitRatio,
  rateFromAmount,
  signedAmount,
  splitRatioText,
  tradeAmount,
  usesField,
} from "./activityFields";

test("a typed amount works out a USD trade's rate and a CAD trade's fee", () => {
  // The broker's CAD 49.63 for a USD 34.99 fill
  const sample = { activityType: "buy", activityQuantity: 0.2582, activityPrice: 135.5065, activityNativeAmount: 34.99 };
  expect(rateFromAmount(sample, -49.63)).toBe(1.418405);
  expect(tradeAmount(sample, 1.418405)).toBe(-49.63);
  const sale = { activityType: "sell", activityQuantity: 4, activityPrice: 145, activityFee: 5 };
  expect(rateFromAmount(sale, 782.41)).toBe(1.360713);
  expect(rateFromAmount({ ...sale, activityFee: 580 }, 10)).toBeNull();

  const buy = { activityType: "buy", activityQuantity: 15, activityPrice: 32.37 };
  expect(feeFromAmount(buy, -490.5)).toBe(4.95);
  expect(feeFromAmount(buy, 400)).toBe(-85.55);
  expect(feeFromAmount({ ...buy, activityType: "sell" }, 480.6)).toBe(4.95);
  expect(counterpartOf("USD")).toBe("activityConversionRate");
  expect(counterpartOf("CAD")).toBe("activityFee");
});

test("while a trade is edited, the field typed last decides the other", () => {
  // A USD buy of 3 at 140 at the day's close
  const usd = {
    activityType: "buy",
    activityDate: "2022-12-01",
    securityID: 2,
    activityQuantity: 3,
    activityPrice: 140,
    activityFee: null,
    activityConversionRate: 1.338304,
    activityAmount: -562.09,
  };
  const follow = (field, changes, typed) =>
    followingValue(field, { ...usd, ...changes }, usd, "USD", typed);
  // Nothing changed: the amount stays as saved
  expect(follow("activityAmount", {}, undefined)).toBeUndefined();
  // More shares: the amount follows, the rate doesn't
  expect(follow("activityAmount", { activityQuantity: 4 }, {})).toBe(-749.45);
  expect(follow("activityConversionRate", { activityQuantity: 4 }, {})).toBeUndefined();
  // A typed amount: the rate follows it, and then the shares
  const typedAmount = { activityAmount: 1 };
  expect(follow("activityConversionRate", { activityAmount: 600 }, typedAmount)).toBe(1.428571);
  expect(follow("activityConversionRate", { activityAmount: 600, activityQuantity: 4 }, typedAmount)).toBe(1.071429);
  expect(follow("activityAmount", { activityAmount: 600 }, typedAmount)).toBeUndefined();
  // A rate that already gives the amount stays
  expect(follow("activityConversionRate", { activityAmount: 562.09 }, typedAmount)).toBeUndefined();
  // A cleared amount puts the saved rate back
  expect(follow("activityConversionRate", { activityAmount: null, activityConversionRate: 1.4 }, typedAmount)).toBe(1.338304);
  // The rate typed after the amount: the amount follows again
  expect(follow("activityAmount", { activityConversionRate: 1.35 }, { activityAmount: 1, activityConversionRate: 2 })).toBe(-567);
  // A new date without a rate typed: the server looks the rate up
  expect(follow("activityAmount", { activityDate: "2022-12-02" }, {})).toBeNull();
  expect(follow("activityAmount", { activityDate: "2022-12-02", activityConversionRate: 1.35 }, { activityConversionRate: 1 })).toBe(-567);

  // A CAD buy: the fee is the counterpart, and a USD-only rate is no input
  const cad = { ...usd, securityID: 1, activityConversionRate: null, activityAmount: -420 };
  expect(followingValue("activityFee", { ...cad, activityAmount: 429.95 }, cad, "CAD", typedAmount)).toBe(9.95);
  expect(followingValue("activityAmount", { ...cad, activityFee: 4.95 }, cad, "CAD", { activityFee: 1 })).toBe(-424.95);
  expect(followingValue("activityAmount", { ...cad, activityDate: "2022-12-02" }, cad, "CAD", {})).toBeUndefined();
  // A new row: nothing saved yet, no rate known
  const added = { activityType: "buy", activityDate: "2022-12-01", activityQuantity: 3, activityPrice: 140 };
  expect(followingValue("activityAmount", added, { activityDate: "2022-12-01" }, "USD", {})).toBeNull();
  expect(followingValue("activityAmount", added, { activityDate: "2022-12-01" }, "CAD", {})).toBe(-420);
  // Not a trade, or no security yet: nothing follows
  expect(followingValue("activityAmount", { ...cad, activityType: "deposit" }, cad, "CAD", {})).toBeUndefined();
  expect(followingValue("activityAmount", added, added, undefined, {})).toBeUndefined();
});

test("the save leaves out the field the server works out", () => {
  expect(followerOf("buy", "USD", {})).toBe("activityAmount");
  expect(followerOf("buy", "USD", { activityAmount: 2, activityConversionRate: 1 })).toBe("activityConversionRate");
  // A USD fee is an input, not the amount's counterpart
  expect(followerOf("sell", "USD", { activityAmount: 1, activityFee: 2 })).toBe("activityConversionRate");
  expect(followerOf("buy", "CAD", { activityAmount: 1 })).toBe("activityFee");
  expect(followerOf("buy", "CAD", { activityAmount: 1, activityFee: 2 })).toBe("activityAmount");
  expect(followerOf("deposit", "CAD", { activityAmount: 1 })).toBeNull();
  expect(followerOf("buy", undefined, {})).toBeNull();
});

test("the dialog's typed amount shows the rate or fee it works out to", () => {
  const fields = { activityType: "buy", activityQuantity: "3", activityPrice: "140", activityAmount: "600" };
  expect(formCounterpart(fields, "USD")).toBe(1.428571);
  expect(formCounterpart(fields, "CAD")).toBe(180);
  expect(formCounterpart({ ...fields, activityAmount: "" }, "USD")).toBeNull();
  expect(formCounterpart({ ...fields, activityPrice: "" }, "CAD")).toBeNull();
});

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

test("a split uses its security, ratio and memo, and no cash", () => {
  for (const field of ["securityID", "activitySplitNew", "activitySplitOld", "splitRatio", "activityMemo"])
    expect(usesField("split", field), field).toBe(true);
  for (const field of ["activityAmount", "activityBookingDate", "activityConversionMemo", "activityQuantity", "activityPrice"])
    expect(usesField("split", field), field).toBe(false);
  expect(usesField("buy", "splitRatio")).toBe(false);
  expect(usesField("dividend", "activityConversionMemo")).toBe(true);
});

test("a split's ratio is typed new for old, and shown as people say it", () => {
  const twoForOne = { activitySplitNew: 2, activitySplitOld: 1 };
  for (const text of ["2:1", "2 for 1", " 2 FOR 1 ", "2/1", "2 : 1"])
    expect(parseSplitRatio(text), text).toEqual(twoForOne);
  expect(parseSplitRatio("1:10")).toEqual({ activitySplitNew: 1, activitySplitOld: 10 });
  for (const text of ["", "2", "2:2", "0:1", "10001:1", "2.5:1", "-2:1", "two for one", null])
    expect(parseSplitRatio(text), String(text)).toBeNull();

  expect(splitRatioText(twoForOne)).toBe("2 for 1");
  expect(splitRatioText({ activitySplitNew: 1, activitySplitOld: 10 })).toBe("1 for 10");
  expect(splitRatioText({ activityType: "buy" })).toBe("");
  expect(splitRatioText(null)).toBe("");
});

test("the form's split: its ratio, and nothing of a trade or cash", () => {
  const security = { securityID: 3, securityCurrency: "CAD" };
  const form = {
    portfolioAccountID: 1,
    activityType: "split",
    activityDate: DateTime.fromISO("2022-12-01"),
    splitRatio: "1:10",
    // Left from another type before Split was picked
    activityAmount: "abc",
    activityQuantity: "5",
    activityMemo: "Consolidation",
  };
  expect(activityFromForm(form, security)).toMatchObject({
    activityType: "split",
    securityID: 3,
    activitySplitNew: 1,
    activitySplitOld: 10,
    activityAmount: null,
    activityQuantity: null,
    activityMemo: "Consolidation",
  });
  expect(() => activityFromForm({ ...form, splitRatio: "1:1" }, security)).toThrow("Enter the ratio");
  expect(() => activityFromForm(form, null)).toThrow("Choose a security.");
  // Another type drops a ratio left in the form
  const deposit = activityFromForm({ ...form, activityType: "deposit", activityAmount: "5" }, null);
  expect(deposit).toMatchObject({ activitySplitNew: null, activitySplitOld: null });
});
