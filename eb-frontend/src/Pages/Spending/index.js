import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { spendingReport } from "./spendingReport";

export { default } from "./Spending";

export async function loader({ request }) {
  const endDate =
    new URL(request.url).searchParams.get("endDate") ??
    DateTime.now().toISODate(); // the browser's date, the server's clock is UTC

  const [rows, categories, categoryGroups, timeOptions, vendors] = await Promise.all([
    fetchWrapper({ url: "reports/spending", searchParams: { endDate } }),
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "category/group" }),
    fetchWrapper({ url: "settings/timeOptions" }),
    fetchWrapper({ url: "vendor" }),
  ]);
  return {
    endDate,
    report: spendingReport({
      rows,
      categories,
      categoryGroups,
      timeOptions,
      vendors,
      endDate,
    }),
  };
}

// Another range, group, envelope or vendor of the same 12 months fetches nothing
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) {
  const onlyViewChanged =
    currentUrl.search !== nextUrl.search &&
    currentUrl.searchParams.get("endDate") ===
      nextUrl.searchParams.get("endDate");
  return defaultShouldRevalidate && !onlyViewChanged;
}
