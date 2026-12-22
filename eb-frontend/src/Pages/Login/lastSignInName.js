// The email or username that last signed in on this browser (localStorage),
// so the sign-in screen's field starts filled in for the email path.
const STORAGE_KEY = "lastSignInName";

export const lastSignInName = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return ""; // storage blocked: the field starts empty
  }
};

export const forgetSignInName = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing was remembered
  }
};

export const rememberSignInName = (name) => {
  try {
    if (name) localStorage.setItem(STORAGE_KEY, name);
  } catch {
    // not remembered; signing in still works
  }
};
