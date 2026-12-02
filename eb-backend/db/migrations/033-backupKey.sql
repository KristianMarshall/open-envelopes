-- Backups on the household's devices (docs/features/device-backups.md): the key
-- that encrypts every copy of a backup that leaves the server (Download in
-- Settings > Backups, and the devices' copies). Made from the household's
-- passphrase with PBKDF2 and its salt; the passphrase itself isn't stored.
ALTER TABLE appSettings
    ADD COLUMN backupKeySalt VARBINARY(16) NULL,
    ADD COLUMN backupKey VARBINARY(32) NULL,
    ADD COLUMN backupKeySetAt DATETIME NULL;
