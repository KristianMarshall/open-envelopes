// Portfolio snapshot loader. The backend owns the as-of calculations and price cache.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";

export { default } from "./Portfolio";
export { default as PortfolioLoading } from "./PortfolioLoading";

export async function loader({ request }) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date") || DateTime.now().toISODate();
  const snapshot = await fetchWrapper({
    url: "portfolio",
    searchParams: { date },
  });
  return { ...snapshot, date: snapshot.date || date };
}
