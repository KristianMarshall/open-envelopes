-- Each user's colours (docs/features/user-theming.md): the accent (a swatch's
-- name or a custom #rrggbb), the side panels (neutral or tinted) and the top
-- bar in the dark scheme (grey or accent). Null is the default for each.
-- Set with PATCH /api/user/theme (User.queries.js: themeFromBody).
ALTER TABLE user
    ADD COLUMN userThemeAccent VARCHAR(7) NULL,
    ADD COLUMN userThemePanels VARCHAR(7) NULL,
    ADD COLUMN userThemeTopBar VARCHAR(6) NULL;
