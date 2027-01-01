import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

export async function loader() {
  let [categories, categoryGroups, timeOptions] = await Promise.all([
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "category/group" }),
    fetchWrapper({ url: "settings/timeOptions" }),
  ]);

  // The pay is Available to Budget's budget and frequency. Not the first row:
  // an envelope with no group sorts before the built-in group
  const paycheque = categories.find((category) => category.categoryID === 1) ?? {};

  //Removes built in categories and deleted categories
  categories = categories.filter(
    (category) => category.catGroupID !== 1 && !category.categoryDeleted
  );
  categoryGroups = categoryGroups.filter((group) => group.catGroupID !== 1);

  const catGroupMap = buildMap(categoryGroups, "catGroupID");

  // Each group's header, then its envelopes. A group with none still shows,
  // so it can be filled or deleted (except the built-in "No Group", which
  // can't be); envelopes without a known group come last
  const header = (catGroupID) => ({
    categoryName: catGroupMap[catGroupID]?.catGroupName,
    catGroupID,
    header: true,
  });
  const orphans = categories.filter((row) => !catGroupMap[row.catGroupID]);
  categories = [
    ...categoryGroups
      .toSorted((a, b) => a.catGroupID - b.catGroupID)
      .flatMap((group) => {
        const rows = categories.filter((row) => row.catGroupID === group.catGroupID);
        if (group.catGroupID === 2 && rows.length === 0) return [];
        return [header(group.catGroupID), ...rows];
      }),
    ...(orphans.length > 0 ? [header(null), ...orphans] : []),
  ];

  // The grid's row IDs (see getBudgetRowId): an envelope is known by its
  // categoryID, a group header needs its own
  categories.forEach((row) => {
    if (row.header) row.gridRowID = `group-${row.catGroupID}`;
  });

  return { categories, categoryGroups, catGroupMap, timeOptions, paycheque };
}

export async function accountLoader() {
  const [accounts, loans, investmentAccounts, netWorthItems, categories] =
    await Promise.all([
      fetchWrapper({ url: "account/settings" }),
      fetchWrapper({ url: "networth/loan" }),
      fetchWrapper({ url: "portfolio/accounts" }),
      fetchWrapper({ url: "networth/category" }),
      fetchWrapper({ url: "category" }),
    ]);

  return { accounts, loans, investmentAccounts, netWorthItems, categories };
}

export async function vendorLoader() {
  let vendors = await fetchWrapper({ url: "vendor" });
  vendors = vendors.filter((vendor) => !vendor.vendorDeleted);
  return { vendors };
}

export async function netWorthItemsLoader() {
  const [netWorthCategories, accounts, loans] = await Promise.all([
    fetchWrapper({ url: "networth/category" }),
    fetchWrapper({ url: "account" }),
    fetchWrapper({ url: "networth/loan" }),
  ]);
  return { netWorthCategories, accounts, loans };
}

export async function usersLoader() {
  const [users, links, passkeys, devices] = await Promise.all([
    fetchWrapper({ url: "users" }),
    fetchWrapper({ url: "users/links" }),
    fetchWrapper({ url: "passkeys" }),
    fetchWrapper({ url: "devices" }),
  ]);
  return { users, links, passkeys, ...devices };
}

export async function connectedAppsLoader() {
  return { grants: await fetchWrapper({ url: "oauth/grants" }) };
}

export async function assistantLoader() {
  const [providers, memory, assistant] = await Promise.all([
    fetchWrapper({ url: "assistant/providers" }),
    fetchWrapper({ url: "assistant/memory" }),
    fetchWrapper({ url: "assistant" }),
  ]);
  return { ...providers, memory, webSearch: assistant.webSearch };
}

export async function displayLoader() {
  return fetchWrapper({ url: "suggestion" });
}

export async function backupsLoader() {
  return fetchWrapper({ url: "backups" });
}

export { BudgetSettings } from "./BudgetSettings";
export { AccountSettings } from "./AccountSettings";
export { VendorSettings } from "./VendorSettings";
export { NetWorthItemsSettings } from "./NetWorthItemsSettings";
export { DisplaySettings } from "./DisplaySettings";
export { ConnectedApps } from "./ConnectedApps";
export { UserSettings } from "./UserSettings";
export { AssistantSettings } from "./AssistantSettings";
export { BackupSettings } from "./BackupSettings";
