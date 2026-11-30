// Finding and saving securities for the Symbol pickers (the grid's cell and
// the phone dialog's field): what is typed is searched through the API
// (`GET /api/portfolio/search`, Yahoo Finance's search) after a short pause,
// and picking a result saves it (`POST /api/portfolio/securities`).
import { useEffect, useState } from "react";
import { fetchWrapper } from "../../utils/api";

// The API's rule: a symbol or part of a name ("S&P 500")
const SEARCH_PATTERN = /^[A-Z0-9 .^=&'-]{1,50}$/;
const PAUSE_MS = 250;

/**
 * The search results for `text` (shown for the text they were found for),
 * whether the search is running, and whether it failed. Text that isn't a
 * symbol or a name isn't searched.
 *
 * @returns {{ matches: object[], loading: boolean, failed: boolean }}
 */
export function useSecuritySearch(text) {
  const query = text.trim().replace(/\s+/g, " ").toUpperCase();
  const canSearch = SEARCH_PATTERN.test(query);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!canSearch) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const matches = await fetchWrapper({
          url: "portfolio/search",
          searchParams: { q: query },
          additionalOptions: { signal: controller.signal },
        });
        if (!controller.signal.aborted) setResult({ query, matches });
      } catch {
        if (!controller.signal.aborted)
          setResult({ query, matches: [], failed: true });
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [canSearch, query]);

  const current = canSearch && result?.query === query;
  return {
    matches: current ? result.matches : [],
    loading: canSearch && !current,
    failed: current && Boolean(result.failed),
  };
}

/** Saves a search result (or returns the security already saved with that symbol) */
export const saveSecurity = (option) =>
  fetchWrapper({
    method: "POST",
    url: "portfolio/securities",
    body: {
      securitySymbol: option.securitySymbol,
      securityName: option.securityName,
      securityCurrency: option.securityCurrency,
      securityType: option.securityType ?? null,
    },
  });
