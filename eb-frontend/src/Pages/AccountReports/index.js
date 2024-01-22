import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { combineCommonObjects, padDateArray } from "../../utils/common";

export async function loader({ request }) {
  const url = new URL(request.url);
  const endDate = url.searchParams.get("endDate");
  const stack = url.searchParams.get("stack") === "true";

  const [accountActivityReport, accountBalanceReport, accounts] =
    await Promise.all([
      fetchWrapper({
        url: "reports/account/activity",
        searchParams: { endDate },
      }),
      fetchWrapper({
        url: "reports/account/balance",
        searchParams: { endDate },
      }),
      fetchWrapper({ url: "account", searchParams: { filterDeleted: true } }),
    ]);

  const paddedAccountActivity = padDateArray(
    combineCommonObjects(accountActivityReport, "date", "accountID"),
    "date",
    endDate ? DateTime.fromISO(endDate) : DateTime.now().startOf("month")
  );

  const paddedAccountBalance = padDateArray(
    combineCommonObjects(accountBalanceReport, "date", "accountID"),
    "date",
    endDate ? DateTime.fromISO(endDate) : DateTime.now().startOf("month")
  );

  return { paddedAccountActivity, paddedAccountBalance, accounts, stack };
}

export { default } from "./AccountReports";
