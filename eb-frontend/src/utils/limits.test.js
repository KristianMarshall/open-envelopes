import { expect, test } from "vitest";
import { LIMITS, refusedKind } from "./limits";

test.each([
  ["statement.PDF", "application/pdf", LIMITS.pdf],
  ["budget.xlsx", "", LIMITS.spreadsheet],
  ["old.xls", "application/vnd.ms-excel", LIMITS.spreadsheet],
  ["letter.docx", "", LIMITS.word],
  ["IMG_1.HEIC", "", LIMITS.picture],
  ["photo.jpg", "image/jpeg", LIMITS.picture],
  ["notes.zip", "application/zip", LIMITS.otherFile],
  ["pdf", "", LIMITS.otherFile],
])("%s is refused as its kind, without its name", (name, type, limit) => {
  expect(refusedKind({ name, type })).toBe(limit);
});
