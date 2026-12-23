-- The getting-started checklist's "Invite someone" step is also done once
-- someone finishes its tour (POST /api/setup-progress/invite-toured): when
-- that first happened, null until then. Like appInstalledAt, it is the household's.
ALTER TABLE appSettings
    ADD COLUMN inviteTouredAt DATETIME NULL;
