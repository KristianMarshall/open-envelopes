// The width of Settings' three tables (Budget Config, Accounts and Vendors),
// so they line up from section to section: Budget Config's columns, the
// widest of the three (40 + 170 + 120 + 110 + 110 + 150 + 75 + 80, a 2px
// border each, and a scrollbar's room). A narrower page shrinks them
// (StripedDataGrid's `width`); the other two stretch their name column.
export const SETTINGS_TABLE_WIDTH = 830;
