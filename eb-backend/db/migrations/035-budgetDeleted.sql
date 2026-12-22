-- Deleting your own account (docs/features/account-deletion.md): when the last
-- person did, budgetDeletedAt is the time and spentSetupCode the SHA-256 of
-- the SETUP_CODE of that moment (NULL when none was set). Registration stays
-- closed until SETUP_CODE is a new one; the next first account clears both.
ALTER TABLE appSettings
    ADD COLUMN budgetDeletedAt DATETIME NULL,
    ADD COLUMN spentSetupCode CHAR(64) NULL;
