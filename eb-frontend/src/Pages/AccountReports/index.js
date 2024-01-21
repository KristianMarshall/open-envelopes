import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { padDateArray } from "../../utils/common";

export async function loader({ request }) {
  const endDate = new URL(request.url).searchParams.get("endDate");

  const [accountActivityReport, accountBalanceReport, accounts] =
    await Promise.all([
      fetchWrapper({
        url: "reports/account/activity",
        searchParams: { endDate },
      }),
      fetchWrapper({
        url: "reports/account/balance",
        searchParams: { endDate, byAccount: true },
      }),
      fetchWrapper({ url: "account" }),
    ]);

  const paddedAccountActivity = padDateArray(
    accountActivityReport,
    "date",
    endDate ? DateTime.fromISO(endDate) : DateTime.now().startOf("month")
  );

  let paddedAccountBalance = accountBalanceReport
    .map((account) => ({
      [account.accountID]: account.accountBalance,
      date: account.date,
    }))
    .reverse();
  /* padDateArray(
    accountBalanceReport.map((account) => ({
      [account.accountID]: account.accountBalance,
      date: account.date,
    })),
    "date",
    endDate ? DateTime.fromISO(endDate) : DateTime.now().startOf("month")
  ); */

  return { paddedAccountActivity, paddedAccountBalance, accounts };
}

export { default } from "./AccountReports";
