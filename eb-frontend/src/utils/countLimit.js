import { fetchWrapper } from "./api";
import { isSampleBudget } from "../SampleBudget/sampleMode";

/**
 * Counts one of the LIMITS someone ran into, for the usage analytics, which
 * only the hosted households keep (docs/code/usage.md, "Limits").
 */
export function countLimit(limit) {
  if (isSampleBudget) return;
  fetchWrapper({ method: "POST", url: "usage/limit", body: { limit } }).catch(() => {
    // The person already sees the limit's message; that it wasn't counted changes nothing
  });
}
