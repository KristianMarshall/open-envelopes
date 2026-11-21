// Token counts and cost estimates of the assistant's replies. The backend puts
// each reply's usage in its message metadata ({ modelID, usage: { input,
// output, cachedInput } }, input including the cached tokens) and lists the
// models with their prices in dollars per million tokens (null when unknown).
// A model's cached price may be missing: cached tokens then cost the input
// price. No price for input or output means no cost estimate, for that reply
// and so for any conversation that holds it.
// Counts are abbreviated ("1.2K", "3.4M"); below 1,000 they stay exact
const number = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export const formatTokens = ({ input, output }) =>
  `${number.format(input)} in · ${number.format(output)} out`;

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
 * @returns {{ input: number, output: number, cost: number|null } | null}
 *   null while no reply has reported its usage
 */
export function conversationTotals(messages, models) {
  const totals = { input: 0, output: 0, cost: 0 };
  let counted = false;
  for (const { role, metadata } of messages) {
    const usage = metadata?.usage;
    if (role !== "assistant" || !usage) continue;
    counted = true;
    totals.input += usage.input;
    totals.output += usage.output;
    const price = models.find((model) => model.id === metadata.modelID)?.prices;
    const cost = usageCost(usage, price);
    totals.cost = cost === null || totals.cost === null ? null : totals.cost + cost;
  }
  return counted ? totals : null;
}

/** "≈ $0.03", or "< $0.01" for less than a cent */
export const formatCost = (cost) =>
  cost < 0.005 ? "< $0.01" : `≈ $${cost.toFixed(2)}`;
