// The least width of Settings' three tables (Budget Config, Accounts and
// Vendors), so they line up from section to section: Budget Config's columns,
// the widest of the three (40 for the row numbers + 170 + 120 + 110 + 110 +
// 150 + 75 + 80, a 2px border each, and a scrollbar's room). A table whose
// columns were made wider grows past it, a narrower page shrinks them
// (StripedDataGrid's `width`), and the other two stretch their name column.
export const SETTINGS_TABLE_WIDTH = 886;
