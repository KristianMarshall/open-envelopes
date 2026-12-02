-- Backups on the household's devices (docs/features/device-backups.md, phase 2):
-- each browser that keeps copies of the backups reports which ones it holds,
-- so Settings > Backups can say where copies live. The ID is random, made by
-- the browser; the files are a JSON list of backup names.
--
-- installID names this budget's database: a fresh install gets a new one, a
-- restored database brings its own back. Devices keep copies per install, so
-- opening a new, empty install never replaces the copies of the budget it
-- should be restored from.
ALTER TABLE appSettings
    ADD COLUMN installID CHAR(36) NOT NULL DEFAULT (UUID());

CREATE TABLE backupDevice
(
	deviceID		CHAR(36)		NOT NULL	PRIMARY KEY,
	userID			MEDIUMINT		NOT NULL,
		CONSTRAINT	backupDevice_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE CASCADE,
	deviceLabel		VARCHAR(100)	NOT NULL,
	deviceFiles		VARCHAR(1000)	NOT NULL,
	deviceSeenAt	DATETIME		NOT NULL
);
