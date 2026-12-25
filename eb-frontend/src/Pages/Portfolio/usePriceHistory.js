// A security's prices over a time range (`GET /api/portfolio/price-history`,
// straight from Yahoo), for its price chart. Fetched again when the security
// or range changes, and after each revalidation of the page's snapshot
// (`snapshot`, the loader's answer), which the refresh button causes.
import { useEffect, useState } from "react";
import { fetchWrapper } from "../../utils/api";

/**
 * @returns {{ prices: { base: object|null, points: object[] }|null,
 *   error: Error|null }} `prices` is null until the first answer for this
 *   security and range
 */
export default function usePriceHistory(securityID, range, snapshot) {
  const key = `${securityID}:${range}`;
  const [answer, setAnswer] = useState({
    key: null,
    prices: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    fetchWrapper({
      url: "portfolio/price-history",
      searchParams: { security: securityID, range },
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
  }, [key, securityID, range, snapshot]);

  return answer.key === key ? answer : { prices: null, error: null };
}
