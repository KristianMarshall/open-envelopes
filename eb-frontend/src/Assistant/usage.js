// Token counts and cost estimates of the assistant's replies. The backend puts
// each reply's usage in its message metadata ({ modelID, usage: { input,
// output, cachedInput } }, input including the cached tokens) and lists the
// models with their prices in dollars per million tokens (null when unknown).
// A model's cached price may be missing: cached tokens then cost the input
// price. No price for input or output means no cost estimate, for that reply
// and so for any conversation that holds it. A web search (the provider's own,
// a `tool-web_search` part) costs SEARCH_PRICE on top of the tokens.
// Counts are abbreviated ("1.2K", "3.4M"); below 1,000 they stay exact
const number = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

// Anthropic and OpenAI both list $10 per 1,000 searches (2026 price lists)
export const SEARCH_PRICE = 0.01;

/** How many web searches a message's parts ran */
export const countSearches = (parts = []) =>
  parts.filter((part) => part.type === "tool-web_search" && part.state === "output-available")
    .length;

export const formatTokens = ({ input, output, searches = 0 }) =>
  `${number.format(input)} in · ${number.format(output)} out` +
  (searches > 0 ? ` · ${searches} ${searches === 1 ? "search" : "searches"}` : "");

/** @returns {number|null} dollars, or null when the model has no usable prices */
export function usageCost({ input, output, cachedInput = 0 }, prices) {
  if (prices?.input == null || prices.output == null) return null;
  const cachedPrice = prices.cached ?? prices.input;
  return (
    ((input - cachedInput) * prices.input +
      cachedInput * cachedPrice +
      output * prices.output) /
    1_000_000
  );
}

/**
 * The tokens and estimated cost of a whole conversation.
 * @param {Array} messages - useChat's messages
 * @param {Array} models - the backend's models ({ id, prices })
 * @returns {{ input: number, output: number, searches: number, cost: number|null } | null}
 *   null while no reply has reported its usage
 */
export function conversationTotals(messages, models) {
  const totals = { input: 0, output: 0, searches: 0, cost: 0 };
  let counted = false;
  for (const { role, metadata, parts } of messages) {
    const usage = metadata?.usage;
    if (role !== "assistant" || !usage) continue;
    counted = true;
    const searches = countSearches(parts);
    totals.input += usage.input;
    totals.output += usage.output;
    totals.searches += searches;
    const price = models.find((model) => model.id === metadata.modelID)?.prices;
    const cost = usageCost(usage, price);
    totals.cost =
      cost === null || totals.cost === null
        ? null
        : totals.cost + cost + searches * SEARCH_PRICE;
  }
  return counted ? totals : null;
}

/** "≈ $0.03", or "< $0.01" for less than a cent */
export const formatCost = (cost) =>
  cost < 0.005 ? "< $0.01" : `≈ $${cost.toFixed(2)}`;
