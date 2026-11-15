import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

export async function loader() {
  let [categories, categoryGroups, timeOptions] = await Promise.all([
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "category/group" }),
    fetchWrapper({ url: "settings/timeOptions" }),
  ]);

  const paycheque = categories[0] || {};

  //Removes built in categories and deleted categories
  categories = categories.filter(
    (category) => category.catGroupID !== 1 && !category.categoryDeleted
  );
  categoryGroups = categoryGroups.filter((group) => group.catGroupID !== 1);

  const catGroupMap = buildMap(categoryGroups, "catGroupID");

  //Splices in category group headers into the data
  let spliceLocation = [];
  let lastCatGroupId = -1;
  categories.forEach((row, index) => {
    if (row.catGroupID !== lastCatGroupId) {
      lastCatGroupId = row.catGroupID;
      spliceLocation.push({ index, catGroupID: row.catGroupID });
    }
  });
  spliceLocation.forEach((catGroup, i) => {
    categories.splice(catGroup.index + i, 0, {
      categoryName: catGroupMap[catGroup.catGroupID]?.catGroupName,
      catGroupID: catGroup.catGroupID,
      header: true,
    });
  });

  // The grid's row IDs (see getBudgetRowId): an envelope is known by its
  // categoryID, a group header needs its own
  categories.forEach((row) => {
    if (row.header) row.gridRowID = `group-${row.catGroupID}`;
  });

  return { categories, categoryGroups, catGroupMap, timeOptions, paycheque };
}

export async function accountLoader() {
  const accounts = await fetchWrapper({ url: "account/settings" });

  return { accounts };
}

export async function vendorLoader() {
  let vendors = await fetchWrapper({ url: "vendor" });
  vendors = vendors.filter((vendor) => !vendor.vendorDeleted);
  return { vendors };
}

export async function connectedAppsLoader() {
  return { grants: await fetchWrapper({ url: "oauth/grants" }) };
}

export async function assistantLoader() {
  const [providers, memory] = await Promise.all([
    fetchWrapper({ url: "assistant/providers" }),
    fetchWrapper({ url: "assistant/memory" }),
  ]);
  return { ...providers, memory };
}

export { BudgetSettings } from "./BudgetSettings";
export { AccountSettings } from "./AccountSettings";
export { VendorSettings } from "./VendorSettings";
export { DisplaySettings } from "./DisplaySettings";
export { ConnectedApps } from "./ConnectedApps";
export { AssistantSettings } from "./AssistantSettings";
