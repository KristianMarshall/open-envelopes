// Fetching the market prices the page needs (`POST /api/portfolio/refresh`).
// The page shows its saved prices at once; this runs once when it opens with
// some security in use (the server skips what was fetched within the hour),
// and again when `refresh()` is called, which the refresh button forces. The
// page is revalidated afterwards.
import { useCallback, useEffect, useState } from "react";
import { useRevalidator } from "react-router";
import { fetchWrapper } from "../../utils/api";

/**
 * @param {string} date - The page's date (yyyy-MM-dd)
 * @param {boolean} wanted - Whether any security is in use
 * @returns {{ refreshing: boolean, failed: string[], error: boolean,
 *   refresh: (force?: boolean) => void }} `failed` are the symbols that
 *   couldn't be fetched, `error` that the request itself failed
 */
export default function usePriceRefresh(date, wanted) {
  const { revalidate } = useRevalidator();
  const [refreshing, setRefreshing] = useState(wanted);
  const [outcome, setOutcome] = useState({ failed: [], error: false });
  // A new request number (and whether to force it) runs the effect again
  const [request, setRequest] = useState({ number: 0, force: false });

  useEffect(() => {
    if (!wanted) return;
    let active = true;
    fetchWrapper({
      method: "POST",
      url: "portfolio/refresh",
      body: { date, force: request.force },
    })
      .then(async ({ failed }) => {
        await revalidate();
        if (active) setOutcome({ failed, error: false });
      })
      .catch(() => {
        if (active) setOutcome({ failed: [], error: true });
      })
      .finally(() => {
        if (active) setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [date, wanted, request, revalidate]);

  const refresh = useCallback((force = false) => {
    setRefreshing(true);
    setRequest((current) => ({ number: current.number + 1, force }));
  }, []);

  return { refreshing, ...outcome, refresh };
}
