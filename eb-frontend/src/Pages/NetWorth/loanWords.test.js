import { afterEach, expect, test } from "vitest";
import { checkedText, checkResult, loansToday, soonerText } from "./loanWords";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

const loan = {
  netWorthCatID: 2,
  loanKind: "other",
  loanRate: 0,
  loanPayment: 100,
  loanFrequency: 12,
  loanPayday: "2026-01-15",
};
const entry = (netWorthID, netWorthDate, netWorthAmt, netWorthCatID = 2) => ({
  netWorthID,
  netWorthDate,
  netWorthAmt,
  netWorthCatID,
});

test("a loan starts from its own latest entry, the last one entered that day", () => {
  const entries = [
    entry(5, "2026-03-01", -900),
    entry(4, "2026-03-01", -950),
    entry(6, "2026-03-02", -1, 3),
    entry(1, "2026-01-01", -1200),
  ];
  const [{ status }] = loansToday([loan], entries, "2026-03-20");
  expect(status).toMatchObject({ owed: 800, checkedDate: "2026-03-01" });
  expect(loansToday([loan], [], "2026-03-20")[0].status).toBeNull();
});

test("a balance is called worked out once a payment came after the check", () => {
  const today = "2026-03-20";
  expect(checkedText({ checkedDate: today, lastPayment: null }, today)).toBe("Checked today");
  expect(checkedText({ checkedDate: "2026-03-01", lastPayment: null }, today)).toMatch(/^Checked Mar 1/);
  expect(checkedText({ checkedDate: "2026-03-01", lastPayment: {} }, today)).toMatch(/^Worked out by the app, checked Mar 1/);
});

test("a check says the difference, and asks about the rate when it is large", () => {
  expect(checkResult(1000, 1000, 100).title).toBe("Exactly the same.");
  expect(checkResult(960.63, 1000, 100)).toEqual({
    title: "$39.37 less than the app worked out.",
    hint: "A small difference is normal. The app carries on from your number.",
  });
  const large = checkResult(1050.01, 1000, 100);
  expect(large.title).toBe("$50.01 more than the app worked out.");
  expect(large.hint).toContain("Did the rate or the payment change?");
  setPrivate(true);
  expect(checkResult(960.63, 1000, 100).title).not.toContain("39");
});

test("paying more says how much sooner, also for a loan that never ends", () => {
  const usual = { date: "2051-01-01", interest: 220000 };
  expect(soonerText(usual, { date: "2048-10-01", interest: 198100 })).toEqual({
    title: "2 years 3 months sooner",
    hint: "and $21,900 less interest",
  });
  expect(soonerText(usual, { date: "2049-12-01", interest: 0 }).title).toBe("1 year 1 month sooner");
  expect(soonerText(usual, { date: "2050-12-25", interest: 0 }).title).toBe("Less than a month sooner");
  expect(soonerText(null, { date: "2048-10-01", interest: 1 }).title).toBe("Paid off around October 2048");
  expect(soonerText(null, null).title).toBe("Still never paid off");
});
