// Available to Budget and Account Transfer: the app's own, not envelopes
const OWN_IDS = [1, 2];
const AMOUNT = 5;

/**
 * The request the assistant's tour types for the user: a small move from their
 * fullest envelope to their emptiest. Without two envelopes, or $5 to move, a
 * question instead.
 *
 * @param {{ categoryID: number, categoryName: string, Balance: number }[]} envelopes
 *   GET /api/category/balance's answer
 */
export function firstRequest(envelopes) {
  const byBalance = envelopes
    .filter((envelope) => !OWN_IDS.includes(envelope.categoryID))
    .sort((a, b) => b.Balance - a.Balance);
  const from = byBalance[0];
  const to = byBalance.at(-1);
  if (byBalance.length < 2 || from.Balance < AMOUNT) return "How is my budget doing this month?";
  return `Move $${AMOUNT} from ${from.categoryName} to ${to.categoryName}`;
}
