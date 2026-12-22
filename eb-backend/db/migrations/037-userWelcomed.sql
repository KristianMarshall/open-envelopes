-- The getting-started welcome (Components/GettingStarted/WelcomeDialog.jsx)
-- shows once per user, before the checklist first opens: whether this user
-- has answered it. Set with PATCH /api/user/getting-started.
ALTER TABLE user
    ADD COLUMN userWelcomed BOOLEAN NOT NULL DEFAULT 0;
