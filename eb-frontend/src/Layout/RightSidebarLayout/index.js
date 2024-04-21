import { defer } from "react-router-dom";
import { fetchWrapper } from "../../utils/api";

export { default } from "./RightSidebarLayout";

export function loader() {
  const accounts = fetchWrapper({
    url: "account/balance",
    searchParams: { filterHidden: true },
  });
  const categoryBalances = fetchWrapper({
    url: "category/balance",
    searchParams: { filterHidden: true },
  });

  return defer({ accounts, categoryBalances });
}
