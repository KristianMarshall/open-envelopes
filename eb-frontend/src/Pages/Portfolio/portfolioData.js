// Adds account names and cash rows to the backend's database-shaped snapshot.
export function portfolioViewData(snapshot) {
  const accountByID = new Map(
    (snapshot.accounts ?? []).map((account) => [
      String(account.portfolioAccountID),
      account,
    ]),
  );
  const holdings = (snapshot.holdings ?? []).map((holding) => ({
    ...holding,
    accountName:
      accountByID.get(String(holding.portfolioAccountID))?.portfolioAccountName ??
      "Account",
  }));
  const holdingRows = [...holdings];
  for (const account of snapshot.accounts ?? []) {
    if (account.cash != null && account.cash !== 0) {
      holdingRows.push({
        portfolioAccountID: account.portfolioAccountID,
        accountName: account.portfolioAccountName,
        securityID: null,
        symbol: "Cash",
        name: "",
        currency: "CAD",
        shares: null,
        price: 1,
        cost: account.cash,
        value: account.cash,
        gain: 0,
        avgCost: null,
        isCash: true,
      });
    }
  }
  const activities = (snapshot.activities ?? []).map((activity) => ({
    ...activity,
    accountName:
      accountByID.get(String(activity.portfolioAccountID))?.portfolioAccountName ??
      "Account",
  }));
  return { accountByID, activities, holdings, holdingRows };
}

export const samePortfolioAccount = (a, b) => String(a) === String(b);
