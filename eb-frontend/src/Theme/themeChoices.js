// A user's colour choices (`{ accent, panels, darkTopBar }`, read by
// makeAppTheme in MainTheme.js) as the API stores them (the user row's
// userTheme* columns, PATCH /api/user/theme) and as this browser remembers
// them, so the app starts in the user's colours before the loader answers.
// MainLayout holds the choices; Settings > Display and updates changes them.

const STORAGE_KEY = "themeChoices";

/** The choices in a user row from GET /api/user (nulls for the defaults) */
export const choicesFromUser = (user) => ({
  accent: user.userThemeAccent,
  panels: user.userThemePanels,
  darkTopBar: user.userThemeTopBar,
});

/** The PATCH /api/user/theme body for the choices */
export const choicesToBody = (choices) => ({
  userThemeAccent: choices.accent ?? null,
  userThemePanels: choices.panels ?? null,
  userThemeTopBar: choices.darkTopBar ?? null,
});

/** The choices this browser last showed, or {} (the default) */
export function readChoicesCopy() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

export function saveChoicesCopy(choices) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
  } catch {
    // Storage may be blocked; the app then starts in the default colours
  }
}
