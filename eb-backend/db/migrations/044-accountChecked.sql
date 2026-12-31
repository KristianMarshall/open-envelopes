-- The day an account's balance was last compared with the bank's
-- (docs/code/account-check.md); null until the first time
ALTER TABLE account ADD COLUMN accountCheckedDate DATE NULL AFTER accountBalanceDate;
