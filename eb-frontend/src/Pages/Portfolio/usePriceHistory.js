// A security's prices over a time range (`GET /api/portfolio/price-history`,
// straight from Yahoo), for its price chart. Fetched again when the security,
// range or its end changes, and after each revalidation of the page's snapshot
// (`snapshot`, the loader's answer), which the refresh button causes.
import { useEffect, useState } from "react";
import { fetchWrapper } from "../../utils/api";

/**
 * @param {string|null} end - The day the range ends on, null for now
 * @returns {{ prices: { base: object|null, points: object[],
 *   next: string|null }|null, error: Error|null }} `prices` is null until the
 *   first answer for this security, range and end
 */
export default function usePriceHistory(securityID, range, end, snapshot) {
  const key = `${securityID}:${range}:${end}`;
  const [answer, setAnswer] = useState({
    key: null,
    prices: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    fetchWrapper({
      url: "portfolio/price-history",
      searchParams: { security: securityID, range, date: end },
    })
      .then((prices) => {
        if (active) setAnswer({ key, prices, error: null });
      })
      .catch((error) => {
        if (active) setAnswer({ key, prices: null, error });
      });
    return () => {
      active = false;
    };
  }, [key, securityID, range, end, snapshot]);

  return answer.key === key ? answer : { prices: null, error: null };
}
