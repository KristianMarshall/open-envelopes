// The words about a loan that more than one place shows.
import { DateTime } from "luxon";

/** `payoff` is loanPayoff's answer for `owed` */
export function payoffText(payoff, owed) {
  if (owed <= 0) return "Paid off";
  if (!payoff) return "These payments don't cover the interest, so it won't be paid off";
  return `Paid off around ${DateTime.fromISO(payoff.date).toFormat("LLLL yyyy")}`;
}
