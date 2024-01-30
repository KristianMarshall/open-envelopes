import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import {
  buildMap,
  combineCommonObjects,
  padDateArray,
} from "../../utils/common";

export async function loader({ request }) {
  const url = new URL(request.url);
  const endDate = url.searchParams.get("endDate");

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

  let paddedAccountActivity = padDateArray(
    combineCommonObjects(accountActivityReport, "date", "accountID"),
    "date",
    endDate
      ? DateTime.fromISO(endDate).startOf("month")
      : DateTime.now().startOf("month")
  );

  //add account net change
  paddedAccountActivity = paddedAccountActivity.map((month) => {
    month.net = 0;
    for (const account in month)
      if (
        account !== "date" &&
        ["income", "expenses"].includes(account.split("_")[0])
      )
        month.net += month[account];
    return month;
  });

  const paddedAccountBalance = padDateArray(
    combineCommonObjects(accountBalanceReport, "date", "accountID"),
    "date",
    endDate
      ? DateTime.fromISO(endDate).startOf("month")
      : DateTime.now().startOf("month")
  );

  const accountMap = buildMap(accounts, "accountID");

  return {
    paddedAccountActivity,
    paddedAccountBalance,
    accounts,
    accountMap,
    endDate,
  };
}

export { default } from "./AccountReports";
