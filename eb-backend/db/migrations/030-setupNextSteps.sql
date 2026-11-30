-- The getting-started checklist's next steps (docs/plans/getting-started-next-steps.md):
-- the ones the household skipped (a comma list of step IDs, in a fixed order;
-- PATCH /api/setup-progress) and when the app first ran installed (POST
-- /api/setup-progress/installed). Both are null at first.
ALTER TABLE appSettings
    ADD COLUMN setupSkipped VARCHAR(200) NULL,
    ADD COLUMN appInstalledAt DATETIME NULL;
