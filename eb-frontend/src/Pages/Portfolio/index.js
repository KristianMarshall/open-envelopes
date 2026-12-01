import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { onlyViewChanged } from "./portfolioData";

export { default } from "./Portfolio";
export { default as PortfolioLoading } from "./PortfolioLoading";

// The page's snapshot, as of the user's own date (the server runs in UTC):
// accounts with their totals, securities, activities, holdings, value
// history and the date of the newest saved price. It is built from saved
// prices only; the page fetches new ones afterwards.
export function loader({ request }) {
  const date =
    new URL(request.url).searchParams.get("date") || DateTime.now().toISODate();
  return fetchWrapper({ url: "portfolio", searchParams: { date } });
}

// Another tab or a holding's view shows the same snapshot, so it fetches
// nothing
export const shouldRevalidate = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) => !onlyViewChanged(currentUrl, nextUrl) && defaultShouldRevalidate;
