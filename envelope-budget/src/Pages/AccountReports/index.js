import { fetchWrapper } from "../../utils/api";

export async function loader({ request }) {
  const monthDelta = new URL(request.url).searchParams.get("monthDelta");

  const { dates, accountReports } = await fetchWrapper({
    url: "reports/account",
    searchParams: { monthDelta },
  });

  return { dates, accountReports, monthDelta };
}

export { default } from "./AccountReports";
