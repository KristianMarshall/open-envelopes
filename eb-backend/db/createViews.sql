-- Views

-- Category View
DROP VIEW IF EXISTS Categories;
CREATE VIEW Categories AS
SELECT categoryID, c.catGroupID, categoryName AS "Envelope Name", categoryBudget AS Budget, c.timeOpID AS Frequency, timeOpName, categoryDate AS "Bill Date", categoryHidden AS Hidden, catGroupName 
FROM category c
	LEFT JOIN timeOptions timeO
    ON c.timeOpID = timeO.timeOpID
    LEFT JOIN catGroup cT
    on c.catGroupID = cT.catGroupID
WHERE NOT categoryID = 2
ORDER BY c.catGroupID, categoryID;

-- Transaction View
DROP VIEW IF EXISTS Transactions;
CREATE VIEW Transactions AS
SELECT transactionID, t.categoryID, t.accountID, t.vendorID, transactionPending, transactionDate, transactionAmt, categoryName, accountName, vendorName, transactionMemo
FROM transaction t
	JOIN category c
    ON t.categoryID = c.categoryID
    JOIN account a
    ON t.accountID = a.accountID
    LEFT JOIN vendor v
    ON t.vendorID = v.vendorID
ORDER BY transactionDate DESC, transactionID DESC;

-- Account Balance View
DROP VIEW IF EXISTS AccountBalance;
CREATE VIEW AccountBalance AS
SELECT COALESCE(SUM(t.transactionAmt), 0) as balance, a.accountID, a.accountName, a.startTransactionID, a.endTransactionID, a.accountHidden
FROM account a
    LEFT JOIN transaction t
    ON a.accountID = t.accountID
WHERE t.transactionPending = 0 OR t.transactionPending IS NULL
GROUP BY a.accountID
HAVING a.endTransactionID IS NULL
ORDER BY a.accountID;

-- Account Pending Balance View
DROP VIEW IF EXISTS AccountPendingBalance;
CREATE VIEW AccountPendingBalance AS
SELECT COALESCE(SUM(t.transactionAmt), 0) as balance, a.accountID, a.accountName, a.startTransactionID, a.endTransactionID, a.accountHidden
FROM account a
    LEFT JOIN transaction t
    ON a.accountID = t.accountID
GROUP BY a.accountID
HAVING a.endTransactionID IS NULL
ORDER BY a.accountID;

-- Category Transaction View
DROP VIEW IF EXISTS CategoryTransfers;
CREATE VIEW CategoryTransfers AS
SELECT catTranID, fromCategoryID, toCategoryID, catTranDate as "Date", catTranAmt as "Amount", fC.categoryName as "From Category",  tC.categoryName as "To Category", catTranMemo as "Memo"
FROM categoryTransfer cT
	join category tC
    on cT.toCategoryID = tC.categoryID
    join category fC
    on cT.fromCategoryID = fC.categoryID
ORDER BY catTranDate DESC, catTranID DESC;

-- Category Activity View
DROP VIEW IF EXISTS CategoryActivity;
CREATE VIEW CategoryActivity AS
SELECT  c.categoryID, SUM(transactionAmt) as Activity, categoryName as Category
FROM category c
	LEFT JOIN transaction t
    ON t.categoryID = c.categoryID
WHERE NOT (c.categoryID = 2) 
GROUP BY Category, c.categoryID;

-- Category Total Budgeted View
DROP VIEW IF EXISTS CategoryTotalBudgeted;
CREATE VIEW CategoryTotalBudgeted AS
SELECT categoryID, SUM(Activity) AS Activity, Category
FROM (	SELECT categoryID, SUM(catTranAmt) as Activity, tC.categoryName as Category
		FROM categoryTransfer cT
			join category tC
			on cT.toCategoryID = tC.categoryID
		GROUP BY Category, categoryID
			UNION ALL
		SELECT categoryID, SUM(catTranAmt)*-1 as Activity, fC.categoryName as Category
		FROM categoryTransfer cT
			join category fC
			on cT.fromCategoryID = fC.categoryID
		GROUP BY Category, categoryID
	  ) as AlmostCategoryBalances
GROUP BY Category, categoryID;

-- Category Balance VIEW
DROP VIEW IF EXISTS CategoryBalance;
CREATE VIEW CategoryBalance AS
SELECT c.categoryID, SUM(Activity) as Balance
FROM	(SELECT categoryID, Activity
		FROM CategoryActivity
			UNION ALL
		SELECT categoryID, Activity
		FROM CategoryTotalBudgeted) as AlmostCategoryBalance
JOIN category c
ON c.categoryID = AlmostCategoryBalance.categoryID
WHERE NOT (c.categoryDeleted = 1)
GROUP BY categoryID;

-- Dashboard VIEW
DROP VIEW IF EXISTS Dashboard;
CREATE VIEW Dashboard AS
SELECT tB.categoryID, tB.category as Category, Balance, cA.Activity, tB.Activity as "Total Budgeted"
FROM CategoryTotalBudgeted tB
	LEFT JOIN CategoryActivity cA
    ON cA.categoryID = tB.categoryID
    JOIN CategoryBalance cB
    ON tB.categoryID = cB.categoryID;

-- Account Activity Report VIEW
DROP VIEW IF EXISTS AccountActivityReport;
CREATE VIEW AccountActivityReport AS
SELECT 
    a.accountID,
    DATE_FORMAT(t.transactionDate, '%Y-%m') AS transactionMonth,
    SUM(CASE
        WHEN t.transactionAmt > 0 THEN t.transactionAmt
        ELSE 0
    END) AS income,
    SUM(CASE
        WHEN t.transactionAmt < 0 THEN t.transactionAmt
        ELSE 0
    END) AS expenses
FROM
    account a
        JOIN
    transaction t ON a.accountID = t.accountID
WHERE NOT t.categoryID = 2
	AND (t.transactionID != a.startTransactionID OR a.startTransactionID IS NULL)
    AND (t.transactionID != a.endTransactionID OR a.endTransactionID IS NULL)
GROUP BY a.accountID , transactionMonth
ORDER BY transactionMonth DESC, a.accountID;

-- Account Balance Report VIEW
DROP VIEW IF EXISTS AccountBalanceReport;
CREATE VIEW AccountBalanceReport AS
SELECT 
    accountID, 
    transactionMonth,
    COALESCE(SUM(monthlyBalance) OVER (
        PARTITION BY accountID 
        ORDER BY transactionMonth
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ), 0) AS accountBalance
FROM (
    SELECT m.accountID, m.month as transactionMonth, COALESCE(monthlyBalance, 0) as monthlyBalance
FROM (SELECT 
        a.accountID, 
        DATE_FORMAT(t.transactionDate, '%Y-%m') AS transactionMonth,
        SUM(t.transactionAmt) AS monthlyBalance
    FROM 
        account a
    JOIN 
        transaction t ON a.accountID = t.accountID
	WHERE a.endTransactionID IS NULL
    GROUP BY 
        a.accountID, 
        transactionMonth) as mAct
	RIGHT JOIN 
		(SELECT DISTINCT DATE_FORMAT(t.transactionDate, '%Y-%m') as month, a.accountID
			FROM transaction t
			CROSS JOIN account a) m
	ON m.month = mAct.transactionMonth AND mAct.accountID = m.accountID
) AS monthlyActivity
ORDER BY 
    transactionMonth DESC,
    accountID;


    -- Net Worth Report VIEW //TODO not working fully
DROP VIEW IF EXISTS NetWorthReport;
CREATE VIEW NetWorthReport AS
SELECT 
    nwC.netWorthCatID,
    DATE_FORMAT(nw.netWorthDate, '%Y-%m') AS transactionMonth,
    SUM(CASE
        WHEN nw.netWorthAmt > 0 THEN nw.netWorthAmt
        ELSE 0
    END) AS assets,
    SUM(CASE
        WHEN nw.netWorthAmt < 0 THEN nw.netWorthAmt
        ELSE 0
    END) AS debts
FROM
    netWorthCategory nwC
        JOIN
    netWorth nw ON nw.netWorthCatID = nw.netWorthCatID
GROUP BY nwC.netWorthCatID, transactionMonth
ORDER BY transactionMonth DESC, nwC.netWorthCatID;