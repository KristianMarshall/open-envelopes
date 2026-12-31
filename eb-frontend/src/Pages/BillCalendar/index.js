import { isSampleBudget } from "../../SampleBudget/sampleMode";
import { fetchWrapper } from "../../utils/api";
import { loader as transactionsLoader, rowsLoader } from "../Transactions/loaders";

export { default } from "./BillCalendar";

const ACCOUNT_TRANSFER = 2;

export async function loader() {
  const [lookups, transactions, categoryBalances] = await Promise.all([
    transactionsLoader(),
    rowsLoader(),
    // Hidden envelopes too: a bill can be in one
    fetchWrapper({ url: "category/balance" }),
  ]);
  return {
    ...lookups,
    // The Cover dialog's envelopes
    categories: lookups.categories.filter(
      (one) => one.categoryID !== ACCOUNT_TRANSFER,
    ),
    transactions,
    categoryBalances,
    // The sample budget has suggestions off, for the tours of Transactions
    isSuggesting: lookups.suggestionSettings.daysAhead > 0 || isSampleBudget,
  };
}
