// Which model the chat uses, remembered in this browser (localStorage). The
// chat request reads `storedModelID()`; the backend falls back to its default
// for an ID it doesn't know.
const STORAGE_KEY = "assistantModelID";

export const storedModelID = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? undefined;
  } catch {
    return undefined; // storage blocked: the default model is used
  }
};

export const storeModelID = (modelID) => {
  try {
    localStorage.setItem(STORAGE_KEY, modelID);
  } catch {
    // the choice then only lasts until the page is closed
  }
};
