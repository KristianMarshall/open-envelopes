import { useLoaderData, useRouteLoaderData } from "react-router";

/**
 * The envelopes' balances: the Accounts panel's, or for a page without the
 * panel (the bill calendar) its own loader's
 */
export default function useCategoryBalances() {
  const page = useLoaderData();
  const { categoryBalances } = useRouteLoaderData("sidebar") ?? page;
  return categoryBalances;
}
