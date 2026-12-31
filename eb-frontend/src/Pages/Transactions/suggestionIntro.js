// Whether this browser has explained what a suggested transaction is
// (localStorage): the first ones open their line by themselves.
const STORAGE_KEY = "suggestions:introduced";

export const areSuggestionsIntroduced = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true; // storage blocked: not on every visit
  }
};

export const saveSuggestionsIntroduced = () => {
  try {
    localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // explained again next time
  }
};
