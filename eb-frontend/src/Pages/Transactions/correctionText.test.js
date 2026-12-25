import { expect, test } from "vitest";
import { correctionText } from "./correctionText";

test("it says that the balance is the same first, then what moved to keep it so", () => {
  const correction = { accountName: "Spending", amount: 50, balanceDate: "2026-12-24" };
  expect(correctionText([correction])).toBe(
    "Spending's balance hasn't changed. This is from before Dec 24, 2026, when you entered that balance, so the starting balance went up by $50.00 to make up for it.",
  );
  expect(correctionText([{ ...correction, amount: -50 }])).toContain("went down by $50.00");
});
