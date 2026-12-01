// Each holding's daily value and cost (`GET /api/portfolio/holding-history`),
// fetched only while the page needs it: a holding's view is open, or the
// value chart is by holding. It is fetched again when the account or date
// changes and after each revalidation of the page's snapshot (`snapshot`,
// the loader's answer: an activity saved, new prices); the last answer stays
// on screen until the new one arrives.
import { useEffect, useState } from "react";
import { fetchWrapper } from "../../utils/api";

/**
 * @param {boolean} wanted - Whether the page shows it
 * @param {string} date - The page's date (yyyy-MM-dd)
 * @param {number|null} accountID - One account, or null for all
 * @param {object} snapshot - The loader's data; a new one fetches again
 * @returns {{ history: object[]|null, error: Error|null }} `history` is
 *   null until the first answer for this account and date
 */
export default function useHoldingHistory(wanted, date, accountID, snapshot) {
  const key = `${date}:${accountID ?? "all"}`;
  const [answer, setAnswer] = useState({
    key: null,
    history: null,
    error: null,
  });

  useEffect(() => {
    if (!wanted) return;
    let active = true;
    fetchWrapper({
      url: "portfolio/holding-history",
      searchParams: { date, account: accountID },
    })
      .then((history) => {
        if (active) setAnswer({ key, history, error: null });
      })
      .catch((error) => {
        if (active) setAnswer({ key, history: null, error });
      });
    return () => {
      active = false;
    };
  }, [wanted, key, date, accountID, snapshot]);

  return answer.key === key ? answer : { history: null, error: null };
}
