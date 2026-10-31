-- Net worth tracks manual items as assets or liabilities, each entry holding
-- the item's balance (a liability's amount owed is stored positive), and
-- budget accounts are included automatically unless switched off.

ALTER TABLE netWorthCategory
	ADD COLUMN netWorthCatType ENUM('asset', 'liability') NOT NULL DEFAULT 'asset';

ALTER TABLE netWorth
	MODIFY COLUMN netWorthAmt DECIMAL(12, 2) NOT NULL;

ALTER TABLE account
	ADD COLUMN accountInNetWorth BOOLEAN NOT NULL DEFAULT 1;

-- Debts used to be entered as negative amounts. A category is a liability when
-- its most recent entry (latest date, then latest ID) is negative, or when that
-- entry is 0 (a paid-off debt) and its entries add up to a negative amount.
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

-- Store a liability's balance as the amount owed, which keeps net worth unchanged
UPDATE netWorth nw
JOIN netWorthCategory nwC ON nwC.netWorthCatID = nw.netWorthCatID
SET nw.netWorthAmt = -nw.netWorthAmt
WHERE nwC.netWorthCatType = 'liability';
