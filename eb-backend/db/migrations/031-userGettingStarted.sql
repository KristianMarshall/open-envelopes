-- The getting-started checklist's two flags, per user (they were per device,
-- in the browser's storage, before v2.33.1): whether it has opened by itself
-- once, and whether "Hide this" hid it. Set with PATCH
-- /api/user/getting-started (User.queries.js: gettingStartedFromBody).
ALTER TABLE user
    ADD COLUMN userGettingStartedOpened BOOLEAN NOT NULL DEFAULT 0,
    ADD COLUMN userGettingStartedHidden BOOLEAN NOT NULL DEFAULT 0;
