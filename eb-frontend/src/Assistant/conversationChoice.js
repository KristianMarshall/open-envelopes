// Which conversation the panel has open, remembered in this browser
// (localStorage) so a reload reopens it. The conversation itself is saved on
// the server (see "Budget assistant" in AGENTS.md).
const STORAGE_KEY = "assistantConversationID";

/** A new conversation's ID: what the chat sends and the server keys it by */
export const newConversationID = () => crypto.randomUUID();

export const storedConversationID = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? undefined;
  } catch {
    return undefined; // storage blocked: the panel starts a new conversation
  }
};

/** Remembers the open conversation; undefined forgets it */
export const storeConversationID = (id) => {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // the conversation then only lasts until the page is closed
  }
};
