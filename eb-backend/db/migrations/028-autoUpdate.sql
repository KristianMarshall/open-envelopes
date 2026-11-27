-- Automatic updates (docs/plans/backups-and-auto-updates.md): whether the
-- updater container installs a new version at night (null: the setup's
-- answer, AUTO_UPDATE) and the household's time zone, which decides when
-- "night" is. The backend hands both to the updater in the status folder's
-- update-settings file (Services/statusFolder.service.js).
ALTER TABLE appSettings
    ADD COLUMN autoUpdate BOOLEAN NULL,
    ADD COLUMN timeZone VARCHAR(64) NULL;
