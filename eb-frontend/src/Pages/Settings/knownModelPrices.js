// Dollars per million tokens for the models whose prices are known; entering
// one of these names in the provider dialog fills the prices in. No provider's
// API returns prices, so any other model's are typed by the user, and a model
// without prices shows token counts only (see Assistant/usage.js).
export const KNOWN_MODEL_PRICES = {
  "claude-sonnet-5-5": { input: 2, output: 10, cached: 0.1 },
  "claude-opus-5-5": { input: 4, output: 20, cached: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cached: null },
};
