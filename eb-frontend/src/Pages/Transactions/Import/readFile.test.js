import { describe, expect, it } from "vitest";
import { hasDecimalComma, parseFileAmount, parseFileDate } from "./cellValues";
import { guessColumns } from "./guessColumns";
import { decodeFile, readCsv } from "./readCsv";
import { fileBalance, toRows } from "./toRows";

const TODAY = "2026-12-22";
// Reads a file the way the dialog does on its first import
function read(text) {
  const file = readCsv(text);
  const { choices, unsure } = guessColumns(file, TODAY);
  return { file, choices, unsure, ...toRows(file.rows, choices) };
}
const brief = (rows) =>
  rows.map(({ date, amount, memo }) => [date, amount, memo]);

describe("cell values", () => {
  it.each([
    ["2026-12-05", "2026-12-05"],
    ["2026/12/5", "2026-12-05"],
    ["20261205", "2026-12-05"],
    ["2026-12-05T10:15:00Z", "2026-12-05"],
    ["12/05/2026", "2026-12-05"],
    ["12/05/26", "2026-12-05"],
    ["5 Dec 2026", "2026-12-05"],
    ["05-Dec-26", "2026-12-05"],
    ["December 5, 2026", "2026-12-05"],
    ["13/05/2026", null],
    ["2026-02-30", null],
    ["COFFEE 12", null],
    ["", null],
  ])("reads the date %s", (text, date) =>
    expect(parseFileDate(text, false)).toBe(date),
  );

  it("reads a date with the day first", () =>
    expect(parseFileDate("12/05/2026", true)).toBe("2026-05-12"));

  it.each([
    ["$1,234.50", 1234.5],
    ["-12", -12],
    ["-$12.10", -12.1],
    ["12.00-", -12],
    ["(12.00)", -12],
    ["+5.25", 5.25],
    ["\u22125.25", -5.25],
    [".5", 0.5],
    ["12,50", null],
    ["1.234,50", null],
    ["12 Main St", null],
    ["", null],
  ])("reads the amount %s", (text, amount) =>
    expect(parseFileAmount(text)).toBe(amount),
  );

  it("knows a decimal comma from a thousands one", () => {
    expect(hasDecimalComma("12,50")).toBe(true);
    expect(hasDecimalComma("1.234,50")).toBe(true);
    expect(hasDecimalComma("1,234.50")).toBe(false);
  });
});

describe("reading bank files", () => {
  it("reads one without a header: date, description, out, in, balance", () => {
    const { file, rows, unsure } = read(
      `12/19/2026,CORNER COFFEE #1234,4.75,,995.25
12/18/2026,PAYROLL DEPOSIT,,800.00,1000.00
12/17/2026,GROCER 55,50.00,,200.00`,
    );
    expect(file.header).toBeNull();
    expect(unsure).toBe(false);
    expect(brief(rows)).toEqual([
      ["2026-12-19", -4.75, "CORNER COFFEE #1234"],
      ["2026-12-18", 800, "PAYROLL DEPOSIT"],
      ["2026-12-17", -50, "GROCER 55"],
    ]);
    expect(fileBalance(rows)).toEqual({ closing: 995.25, opening: 250 });
  });

  it("reads one with two descriptions and account and cheque numbers", () => {
    const { rows, choices } = read(
      `"Account Type","Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"
Chequing,01234-1234567,12/1/2026,,"CONTACTLESS","CORNER COFFEE",-4.75,,
Chequing,01234-1234567,12/14/2026,12,"CHEQUE","",-100.00,,`,
    );
    expect(choices.columns.slice(0, 8)).toEqual([
      "ignore",
      "ignore",
      "date",
      "ignore",
      "description",
      "description",
      "amount",
      "ignore",
    ]);
    expect(brief(rows)).toEqual([
      ["2026-12-01", -4.75, "CONTACTLESS CORNER COFFEE"],
      ["2026-12-14", -100, "CHEQUE"],
    ]);
  });

  it("skips the lines above the header and keeps line numbers", () => {
    const { rows, errors } = read(
      `Following data is valid as of 20261222

First Bank Card,Transaction Type,Date Posted,Transaction Amount,Description
'5001',DEBIT,20261203,-20.00,ONE
'5001',DEBIT,20261204,oops,TWO
'5001',DEBIT,20261205,0.00,THREE`,
    );
    expect(brief(rows)).toEqual([["2026-12-03", -20, "ONE"]]);
    expect(errors).toEqual([{ line: 5, text: 'the amount "oops"' }]);
  });

  it("prefers the transaction's date to the posting date", () => {
    const { rows } = read(
      `Posting Date,Transaction Date,Description,Amount
2026-12-05,2026-12-03,ONE,-1`,
    );
    expect(rows[0].date).toBe("2026-12-03");
  });

  it("reads the vendor and envelope another budget app exports", () => {
    const { rows } = read(
      `Date,Merchant,Category,Account,Original Statement,Notes,Amount
2026-12-05,Corner Coffee,Eating Out,Visa,CORNER COFFEE 12,,-4.75`,
    );
    expect(rows[0]).toMatchObject({
      vendorName: "Corner Coffee",
      envelopeName: "Eating Out",
      amount: -4.75,
    });
  });

  it("reads semicolons, accents and a byte order mark", () => {
    const bytes = Uint8Array.from(
      "Date;Description;Montant;Amount\n2026-12-05;CAF\xc9;x;-4.75",
      (c) => c.charCodeAt(0),
    );
    expect(read(decodeFile(bytes)).rows[0].memo).toBe("CAF\u00c9");
    expect(
      read("\ufeffDate,Description,Amount\n2026-12-05,A,-1").file.header[0],
    ).toBe("Date");
  });

  it("swaps a card's purchases listed as positive, and its balance owed", () => {
    const { rows, choices } = read(
      `Date,Description,Amount,Balance
2026-12-01,A,10,110
2026-12-02,B,20,130
2026-12-03,C,30,160
2026-12-04,D,40,200
2026-12-05,E,50,250
2026-12-06,PAYMENT,-100,150`,
    );
    expect(choices.swap).toBe(true);
    expect(rows.map((row) => row.amount)).toEqual([
      -10, -20, -30, -40, -50, 100,
    ]);
    expect(fileBalance(rows)).toEqual({ closing: -150, opening: -100 });
  });

  it("asks when the dates can be read two ways", () => {
    const dates = (...cells) =>
      read(cells.map((cell) => `${cell},SHOP,-1.00`).join("\n"));
    expect(dates("01/02/2026", "01/03/2026").unsure).toBe(true);
    // Day 13 settles it
    expect(dates("01/02/2026", "13/02/2026").choices.dayFirst).toBe(true);
    expect(dates("01/02/2026", "02/13/2026").choices.dayFirst).toBe(false);
    // Only one way is in order
    expect(
      dates("01/11/2026", "05/11/2026", "02/12/2026").choices.dayFirst,
    ).toBe(true);
    // Read with the month first, one would be in the future
    const file = readCsv("03/05/2026,A,-1.00\n07/05/2026,B,-1.00");
    expect(guessColumns(file, "2026-06-15").choices.dayFirst).toBe(true);
  });

  it("ignores a balance that doesn't move with the amounts", () => {
    const { rows } = read(
      `Date,Description,Amount,Balance
2026-12-01,A,-10,500
2026-12-02,B,-20,30
2026-12-03,C,-30,999`,
    );
    expect(fileBalance(rows)).toBeNull();
  });

  it("refuses a file without transactions", () => {
    expect(() => readCsv("hello\nworld")).toThrow("No transactions were found");
    expect(() => readCsv("")).toThrow("No transactions were found");
  });

  it("says a decimal comma can't be read", () => {
    const file = readCsv(
      'Date,Description,Amount\n2026-12-01,A,-1.00\n2026-12-01,B,"12,50"',
    );
    const { errors } = toRows(file.rows, {
      columns: ["date", "description", "amount"],
      dayFirst: false,
      swap: false,
    });
    expect(errors[0].text).toMatch("a comma for cents");
  });
});
