// Width limits and the saved preference for AssistantPanel's desktop drawer.
export const DEFAULT_ASSISTANT_DRAWER_WIDTH = 380;
export const MIN_ASSISTANT_DRAWER_WIDTH = 320;
const MAX_ASSISTANT_DRAWER_WIDTH = 1220;
const STORAGE_KEY = "assistantDrawerWidth";

export const maxAssistantDrawerWidth = (viewportWidth) =>
  Math.max(
    MIN_ASSISTANT_DRAWER_WIDTH,
    Math.min(MAX_ASSISTANT_DRAWER_WIDTH, Math.floor(viewportWidth * 0.6)),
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

export const storeAssistantDrawerWidth = (width) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // The resized width still applies until the page is closed.
  }
};
