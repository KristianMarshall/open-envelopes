import { describe, expect, it } from "vitest";
import { findDuplicates } from "./findDuplicates";
import { fileShape, findKnown, pickAccount } from "./knownFile";
import { placeKey, placeLabel } from "./placeName";
import { importBody, matchRows, reviewImport } from "./reviewImport";
import { suggestEnvelopes, topEnvelopes } from "./suggestEnvelopes";

let nextID = 1;
const row = (date, amount, memo = "", extra = {}) => ({
  line: 1,
  date,
  amount,
  memo,
  vendorName: "",
  envelopeName: "",
  balance: null,
  ...extra,
});
const saved = (date, amount, memo = "", extra = {}) => ({
  transactionID: nextID++,
  accountID: 1,
  transactionDate: date,
  transactionAmt: amount,
  transactionMemo: memo,
  categoryID: 10,
  vendorID: null,
  ...extra,
});
const categories = [
  { categoryID: 1, categoryName: "Available to Budget" },
  { categoryID: 2, categoryName: "Account Transfer" },
  { categoryID: 10, categoryName: "🛒 Groceries" },
  { categoryID: 11, categoryName: "Eating Out" },
  { categoryID: 12, categoryName: "Gas" },
  { categoryID: 13, categoryName: "Old One", categoryDeleted: 1 },
];
const vendors = [{ vendorID: 5, vendorName: "Corner Coffee" }];

describe("place names", () => {
  it("reads one place from descriptions with different numbers", () => {
    expect(placeLabel("CORNER COFFEE #1234 TORONTO")).toBe(
      "CORNER COFFEE TORONTO",
    );
    expect(placeKey("CORNER COFFEE #1234 TORONTO")).toBe(
      placeKey("Corner Coffee #88 Toronto"),
    );
    expect(placeLabel("12345")).toBe("12345");
    expect(placeKey(null)).toBe("");
  });
});

describe("findDuplicates", () => {
  it("is sure about the same day and asks about a nearby one", () => {
    const [a, b, c, d] = findDuplicates(
      [
        row("2026-12-10", -5, "SHOP"),
        row("2026-12-14", -9, "GAS BAR"),
        row("2026-12-20", -9, "GAS BAR"),
        row("2026-12-10", -6),
      ],
      [saved("2026-12-10", -5, "typed"), saved("2026-12-12", -9, "gas")],
      vendors,
    );
    expect(a.sure).toBe(true);
    expect(b.sure).toBe(false);
    expect([c, d]).toEqual([null, null]);
  });

  it("matches a transaction once, so a second equal one is new", () => {
    const matches = findDuplicates(
      [row("2026-12-10", -5, "COFFEE 1"), row("2026-12-10", -5, "COFFEE 2")],
      [saved("2026-12-10", -5, "COFFEE 1")],
      vendors,
    );
    expect(matches.map(Boolean)).toEqual([true, false]);
  });

  it("takes the same place on another day as another visit", () => {
    expect(
      findDuplicates(
        [row("2026-12-11", -5, "COFFEE 22")],
        [saved("2026-12-10", -5, "COFFEE 1")],
        vendors,
      ),
    ).toEqual([null]);
  });

  it("asks about a pending bill whose amount changed", () => {
    const bank = row("2026-12-11", -82.15, "HYDRO ONE 1234");
    const ask = (transaction) =>
      findDuplicates(
        [bank],
        [transaction],
        [{ vendorID: 7, vendorName: "Hydro One" }],
      )[0];
    const byVendor = saved("2026-12-08", -80, null, {
      vendorID: 7,
      transactionPending: 1,
    });
    expect(ask(byVendor)).toEqual({ sure: false, transaction: byVendor });
    // Added from a suggestion, with last month's description
    const byMemo = {
      ...byVendor,
      vendorID: null,
      transactionMemo: "Hydro One 99",
    };
    expect(ask(byMemo)).toBeTruthy();
    expect(ask({ ...byMemo, transactionAmt: -82.15 })).toBeTruthy();

    expect(ask({ ...byVendor, transactionPending: 0 })).toBeNull();
    expect(ask({ ...byVendor, transactionDate: "2026-12-01" })).toBeNull();
    expect(ask({ ...byVendor, transactionAmt: -20 })).toBeNull();
    expect(ask({ ...byVendor, transactionAmt: 80 })).toBeNull();
    expect(ask({ ...byVendor, vendorID: 5 })).toBeNull();
  });
});

describe("suggestEnvelopes", () => {
  const suggest = (rows, transactions = []) =>
    suggestEnvelopes(rows, { transactions, categories, vendors }).map(
      ({ categoryID }) => categoryID,
    );

  it("goes by the file, then the past, then money in, then words", () => {
    expect(
      suggest(
        [
          row("2026-12-01", -5, "X", { envelopeName: "groceries" }),
          row("2026-12-01", -5, "", { vendorName: "corner coffee" }),
          row("2026-12-01", -5, "BOOKS 12"),
          row("2026-12-01", -5, "CORNER COFFEE 12 TORONTO"),
          row("2026-12-01", 500, "PAYROLL"),
          row("2026-12-01", -40, "SHELL GAS BAR"),
          row("2026-12-01", -40, "THE GROCERIES PLACE"),
          row("2026-12-01", -40, "SOMETHING ELSE"),
        ],
        [
          saved("2026-11-02", -5, "BOOKS 3", { categoryID: 12 }),
          saved("2026-11-01", -5, "BOOKS 1", { categoryID: 11 }),
          saved("2026-11-01", -5, "", { vendorID: 5, categoryID: 11 }),
        ],
      ),
    ).toEqual([10, 11, 12, 11, 1, 12, 10, null]);
  });

  it("asks about a refund, and never suggests a deleted envelope", () => {
    expect(
      suggest(
        [
          row("2026-12-01", -5, "ZED"),
          row("2026-12-02", 5, "ZED"),
          row("2026-12-02", -5, "YY"),
        ],
        [saved("2026-11-01", -5, "YY", { categoryID: 13 })],
      ),
    ).toEqual([null, null, null]);
  });

  it("offers the envelopes used most first", () => {
    expect(
      topEnvelopes(categories, [12, 12, 11, 1, 1, 1], 2).map(
        ({ categoryID }) => categoryID,
      ),
    ).toEqual([12, 11]);
  });
});

describe("known files", () => {
  const file = (cells) => ({ header: null, rows: [{ line: 1, cells }] });

  it("knows a file by its names, or without them by its columns", () => {
    const shape = fileShape(file(["2026-12-01", "A", "5.00", "", "9.00"]));
    const remembered = [{ accountID: 1, shape, choices: {} }];
    expect(
      findKnown(file(["2026-12-02", "B", "", "7.00", "9.00"]), remembered),
    ).toHaveLength(1);
    expect(findKnown(file(["2026-12-02", "B", "7.00"]), remembered)).toEqual(
      [],
    );
    expect(
      findKnown({ header: ["Date"], rows: [] }, [
        { accountID: 1, shape: "names|date", choices: {} },
      ]),
    ).toHaveLength(1);
  });

  const accounts = (one, two) => [
    { accountID: 1, balance: 100, transactions: one },
    { accountID: 2, balance: 250, transactions: two },
  ];
  it("picks the account by its balance, then its transactions", () => {
    const rows = [row("2026-12-01", -5), row("2026-12-02", -6)];
    const both = [1, 2];
    expect(pickAccount(rows, { opening: 250 }, both, accounts([], []))).toBe(2);
    expect(
      pickAccount(rows, null, both, accounts([saved("2026-12-01", -5)], [])),
    ).toBe(1);
    expect(pickAccount(rows, null, both, accounts([], []))).toBeNull();
    expect(pickAccount(rows, null, [2], accounts([], []))).toBe(2);
    // Its balance fits neither: another card at the same bank
    expect(pickAccount(rows, { opening: 7 }, [2], accounts([], []))).toBeNull();
  });
});

describe("reviewImport", () => {
  const NONE = { places: {}, envelopes: {}, included: {}, balance: null };
  const start = saved("2026-12-01", 1000);
  const account = {
    accountID: 1,
    accountName: "Chequing",
    startTransactionID: start.transactionID,
    accountBalanceDate: "2026-12-01",
  };
  const review = (rows, transactions, answers = {}, one = account) => {
    const matched = matchRows(rows, one, {
      transactions,
      accounts: [one],
      categories,
      vendors,
    });
    return reviewImport(
      matched,
      one,
      transactions,
      { ...NONE, ...answers },
      "2026-12-22",
    );
  };

  it("counts history apart and compares with the bank's balance", () => {
    const rows = [
      row("2026-11-20", -30, "GROCERIES", { balance: 1000 }),
      row("2026-12-05", -100, "ZED", { balance: 900 }),
      row("2026-12-06", -10, "ZED", { balance: 890 }),
    ];
    // Typed since the file was made
    const later = saved("2026-12-20", -40);
    const result = review(rows, [later, start]);
    expect(result).toMatchObject({
      current: 960,
      after: 850,
      offBy: 0,
      history: 1,
      left: 1,
    });
    expect(result.toChoose).toMatchObject([
      { place: "zed", name: "ZED", categoryID: null, count: 2, total: -110 },
    ]);
    expect(review(rows, [later, start], { places: { zed: 11 } }).left).toBe(0);
  });

  it("says how far off a transaction left out makes it", () => {
    const result = review(
      [row("2026-12-05", -100, "GROCERIES", { balance: 900 })],
      [start],
      { included: { 0: false } },
    );
    expect(result).toMatchObject({ after: 1000, offBy: 100, added: [] });
  });

  it("keeps a place that is left out listed, without asking for its envelope", () => {
    const rows = [
      row("2026-12-05", -100, "ZED"),
      row("2026-12-06", -10, "ZED"),
    ];
    const one = review(rows, [start], { included: { 0: false } });
    expect(one).toMatchObject({ left: 1, leftOut: 1 });
    expect(one.toChoose).toMatchObject([
      { leftOut: false, count: 1, total: -10 },
    ]);
    const both = review(rows, [start], { included: { 0: false, 1: false } });
    expect(both).toMatchObject({ left: 0, leftOut: 2, added: [] });
    expect(both.toChoose).toMatchObject([
      { leftOut: true, count: 2, total: -110 },
    ]);
  });

  it("leaves out what is here, and what may be until answered", () => {
    const rows = [
      row("2026-12-05", -5, "GROCERIES"),
      row("2026-12-09", -6, "GROCERIES"),
    ];
    const own = [
      saved("2026-12-07", -6, "food"),
      saved("2026-12-05", -5),
      start,
    ];
    expect(review(rows, own)).toMatchObject({ added: [], alreadyHere: 1 });
    const answered = review(rows, own, { included: { 1: true } });
    expect(answered.added).toHaveLength(1);
    expect(answered.maybes).toHaveLength(1);
  });

  it("gives an account without a balance the file's, or asks", () => {
    const fresh = {
      ...account,
      startTransactionID: null,
      accountBalanceDate: null,
    };
    const rows = (balance) => [row("2026-12-05", -5, "GROCERIES", { balance })];
    expect(review(rows(300), [], {}, fresh)).toMatchObject({
      newBalance: { amount: 300, date: "2026-12-06" },
      after: 300,
      history: 1,
      asksBalance: false,
      offBy: null,
    });
    expect(review(rows(null), [], {}, fresh)).toMatchObject({
      newBalance: null,
      asksBalance: true,
    });
    expect(review(rows(null), [], { balance: -20 }, fresh).newBalance).toEqual({
      amount: -20,
      date: "2026-12-22",
    });
  });

  it("posts what was pending and is in the file", () => {
    const pending = saved("2026-12-05", -30, "", { transactionPending: 1 });
    const other = saved("2026-12-06", -7, "", { transactionPending: 1 });
    const rows = [row("2026-12-05", -30, "GROCERIES", { balance: 970 })];
    expect(review(rows, [other, pending, start])).toMatchObject({
      posted: [{ transactionID: pending.transactionID, transactionAmt: -30 }],
      current: 1000,
      after: 970,
      offBy: 0,
    });
  });

  it("gives a pending bill the file's amount", () => {
    const pending = saved("2026-12-04", -30, null, {
      vendorID: 5,
      transactionPending: 1,
    });
    const rows = [
      row("2026-12-05", -33.5, "CORNER COFFEE", { balance: 966.5 }),
    ];
    const result = review(rows, [pending, start]);
    expect(result).toMatchObject({
      added: [],
      posted: [{ transactionID: pending.transactionID, transactionAmt: -33.5 }],
      after: 966.5,
      offBy: 0,
    });
    expect(result.maybes).toHaveLength(1);
  });

  it("sends the rows to add with their envelopes", () => {
    const result = review([row("2026-12-05", -5, "GROCERIES 1")], [start]);
    expect(importBody(result, 1, { shape: "s", choices: {} })).toEqual({
      accountID: 1,
      balance: null,
      posted: [],
      file: { shape: "s", choices: {} },
      rows: [
        {
          transactionDate: "2026-12-05",
          transactionAmt: -5,
          categoryID: 10,
          transactionMemo: "GROCERIES 1",
          vendorName: undefined,
        },
      ],
    });
  });
});
