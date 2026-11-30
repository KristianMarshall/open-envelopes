import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import {
  buildMap,
  combineCommonObjects,
  padDateArray,
} from "../../utils/common";

export async function loader({ request }) {
  const url = new URL(request.url);
  const endDate =
    url.searchParams.get("endDate") ?? DateTime.now().toISODate(); // the browser's date, the server's clock is UTC
  const urlFilterCategories = url.searchParams
    .get("filterCategories")
    ?.split(",")
    ?.map(Number);

  const [accountActivityReport, accountBalanceReport, accounts, categories] =
    await Promise.all([
      fetchWrapper({
        url: "reports/account/activity",
        searchParams: { endDate, filterCategories: urlFilterCategories },
      }),
      fetchWrapper({
        url: "reports/account/balance",
        searchParams: { endDate },
      }),
      fetchWrapper({ url: "account", searchParams: { filterDeleted: true } }),
      fetchWrapper({
        url: "category",
        searchParams: { filterDeleted: true },
      }), //TODO add category filter deleted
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

  const filteredCategories = categories.filter(
    (category) => category.categoryID !== 2 && !category.categoryDeleted
  );

  const accountMap = buildMap(accounts, "accountID");
  const categoryMap = buildMap(filteredCategories, "categoryID");

  return {
    paddedAccountActivity,
    paddedAccountBalance,
    accounts,
    accountMap,
    endDate,
    categories: filteredCategories,
    categoryMap,
    urlFilterCategories,
  };
}

export { default } from "./AccountReports";
