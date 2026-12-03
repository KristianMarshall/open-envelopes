import { afterEach, expect, test } from "vitest";
import { fundingSummary } from "./fundingSummary";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

const preview = {
  count: 42,
  firstDate: "2023-03-04",
  lastDate: "2026-11-20",
  totalIn: 18500,
  totalOut: 600,
  typedDeposits: 0,
  typedDepositTotal: 0,
  typedWithdrawals: 0,
  typedWithdrawalTotal: 0,
};

test("the summary gives the count, the months and the totals", () => {
  expect(fundingSummary(preview, "TFSA")).toEqual({
    summary: "42 transactions, Mar 2023 to Nov 2026: $18,500.00 in, $600.00 out.",
    warning: null,
  });
});

test("in privacy mode the totals are hidden, and the count and months stay", () => {
  setPrivate(true);
  const { summary, warning } = fundingSummary(
    { ...preview, typedDeposits: 3, typedDepositTotal: 1500 },
    "TFSA",
  );
  expect(summary).toBe("42 transactions, Mar 2023 to Nov 2026: $•••• in, $•••• out.");
  expect(warning).toBe(
    "TFSA already has 3 typed deposits ($••••). Delete any that are also in this envelope, or they count twice.",
  );
});

test("typed deposits are warned about", () => {
  const { warning } = fundingSummary(
    { ...preview, typedDeposits: 3, typedDepositTotal: 1500 },
    "TFSA",
  );
  expect(warning).toBe(
    "TFSA already has 3 typed deposits ($1,500.00). Delete any that are also in this envelope, or they count twice.",
  );
});

test("typed withdrawals share the warning", () => {
  const { warning } = fundingSummary(
    {
      ...preview,
      typedDeposits: 1,
      typedDepositTotal: 100,
      typedWithdrawals: 2,
      typedWithdrawalTotal: 50,
    },
    "RRSP",
  );
  expect(warning).toBe(
    "RRSP already has 1 typed deposit ($100.00) and 2 typed withdrawals ($50.00). Delete any that are also in this envelope, or they count twice.",
  );
});

test("one transaction in one month, and none", () => {
  expect(
    fundingSummary(
      { ...preview, count: 1, lastDate: "2023-03-20", totalIn: 5, totalOut: 0 },
      "TFSA",
    ).summary,
  ).toBe("1 transaction, Mar 2023: $5.00 in, $0.00 out.");
  expect(
    fundingSummary(
      { ...preview, count: 0, firstDate: null, lastDate: null, totalIn: 0, totalOut: 0 },
      "TFSA",
    ).summary,
  ).toBe("This envelope has no transactions yet.");
});
