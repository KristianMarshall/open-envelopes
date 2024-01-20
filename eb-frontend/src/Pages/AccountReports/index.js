import { fetchWrapper } from "../../utils/api";

export async function loader({ request }) {
  const monthDelta = new URL(request.url).searchParams.get("monthDelta");

  const { accountActivityReport } = await fetchWrapper({
    url: "reports/account",
    searchParams: { monthDelta },
  });

  return { accountActivityReport };
}

export { default } from "./AccountReports";
