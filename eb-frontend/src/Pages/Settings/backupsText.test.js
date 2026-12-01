import { expect, test } from "vitest";
import { backupLabel, sizeText } from "./backupsText";

test("sizes in bytes, KB or MB", () => {
  expect(sizeText(512)).toBe("512 bytes");
  expect(sizeText(850_000)).toBe("830 KB");
  expect(sizeText(2_516_582)).toBe("2.4 MB");
});

test("a backup's label from its name", () => {
  expect(backupLabel("budget-2026-12-01-0302.sql.gz")).toBeNull();
  expect(backupLabel("budget-2026-12-01-0302-before-2.34.3.sql.gz")).toBe("before 2.34.3");
  expect(backupLabel("budget-2026-12-01-0302-before-restore.sql.gz")).toBe("before restore");
  expect(backupLabel("budget-2026-12-01-0302-manual.sql.gz")).toBe("manual");
});
