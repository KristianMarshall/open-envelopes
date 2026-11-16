// Width limits and the saved preference for AssistantPanel's desktop drawer.
export const DEFAULT_ASSISTANT_DRAWER_WIDTH = 380;
export const MIN_ASSISTANT_DRAWER_WIDTH = 320;
// The drawer is at most this share of the window (the CSS uses it as vw, so
// it narrows with the window without a resize listener). 70% lets a 1920px
// window push the page into list view, with the left sidebar open or closed
export const MAX_DRAWER_VW = 70;
const STORAGE_KEY = "assistantDrawerWidth";

export const maxAssistantDrawerWidth = (viewportWidth) =>
  Math.max(
    MIN_ASSISTANT_DRAWER_WIDTH,
    Math.floor((viewportWidth * MAX_DRAWER_VW) / 100),
  );

export const clampAssistantDrawerWidth = (width, viewportWidth) => {
  if (!Number.isFinite(width)) return DEFAULT_ASSISTANT_DRAWER_WIDTH;
  return Math.round(
    Math.max(
      MIN_ASSISTANT_DRAWER_WIDTH,
      Math.min(maxAssistantDrawerWidth(viewportWidth), width),
    ),
  );
};

export const readAssistantDrawerWidth = () => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null || stored.trim() === "") return DEFAULT_ASSISTANT_DRAWER_WIDTH;
    const width = Number(stored);
    return Number.isFinite(width)
      ? clampAssistantDrawerWidth(width, window.innerWidth)
      : DEFAULT_ASSISTANT_DRAWER_WIDTH;
  } catch {
    return DEFAULT_ASSISTANT_DRAWER_WIDTH;
  }
};

// The width the drawer takes beside the page right now (0 closed or on a
// phone), for the page's layout breakpoints (Hooks/usePageMediaQuery.js).
let shownWidth = 0;
const listeners = new Set();

export const publishAssistantDrawerWidth = (width) => {
  if (width === shownWidth) return;
  shownWidth = width;
  listeners.forEach((listener) => listener());
};

export const subscribeAssistantDrawerWidth = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getAssistantDrawerWidth = () => shownWidth;

export const storeAssistantDrawerWidth = (width) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // The resized width still applies until the page is closed.
  }
};
