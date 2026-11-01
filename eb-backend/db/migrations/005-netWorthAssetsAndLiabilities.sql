-- Net worth tracks manual items as assets or liabilities, each entry holding
-- the item's balance as a signed amount, like transactions and account
-- balances: an asset's entries are 0 or more and a liability's are 0 or less.
-- Budget accounts are included automatically unless switched off.

ALTER TABLE netWorthCategory
	ADD COLUMN netWorthCatType ENUM('asset', 'liability') NOT NULL DEFAULT 'asset';

ALTER TABLE netWorth
	MODIFY COLUMN netWorthAmt DECIMAL(12, 2) NOT NULL;

ALTER TABLE account
	ADD COLUMN accountInNetWorth BOOLEAN NOT NULL DEFAULT 1;

-- Debts have always been entered as negative amounts, so existing entries keep
-- their amounts (and net worth keeps its history). A category is a liability
-- when its most recent entry (latest date, then latest ID) is negative, or when
-- that entry is 0 (a paid-off debt) and its entries add up to a negative amount.
UPDATE netWorthCategory nwC
JOIN (
	SELECT DISTINCT
		netWorthCatID,
		FIRST_VALUE(netWorthAmt) OVER (
			PARTITION BY netWorthCatID
			ORDER BY netWorthDate DESC, netWorthID DESC
		) AS latestAmt,
		SUM(netWorthAmt) OVER (PARTITION BY netWorthCatID) AS totalAmt
	FROM netWorth
) nw ON nw.netWorthCatID = nwC.netWorthCatID
SET nwC.netWorthCatType = 'liability'
WHERE nw.latestAmt < 0 OR (nw.latestAmt = 0 AND nw.totalAmt < 0);
