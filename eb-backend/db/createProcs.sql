-- Stored Procedures

-- Category Balance Ending on Date
DROP PROCEDURE IF EXISTS CategoryBalanceOnDate;
CREATE PROCEDURE CategoryBalanceOnDate(date DATE)
BEGIN
SELECT SUM(Activity) as Balance, Category
FROM	(SELECT  SUM(transactionAmt) as Activity, categoryName as Category
		 FROM transaction t
			join category c
			on t.categoryID = c.categoryID
			join account a
			on t.accountID = a.accountID
			left join vendor v
			on t.vendorID = v.vendorID
		 WHERE NOT (t.categoryID = 2) 
			AND transactionDate <= date
		 GROUP BY Category
				UNION ALL
		SELECT SUM(catTranAmt) as Activity, tC.categoryName as Category
		FROM categoryTransfer cT
			join category tC
			on cT.toCategoryID = tC.categoryID
		WHERE catTranDate <= date
		GROUP BY Category
				UNION ALL
		SELECT SUM(catTranAmt)*-1 as Activity, fC.categoryName as Category
		FROM categoryTransfer cT
			join category fC
			on cT.fromCategoryID = fC.categoryID
		WHERE catTranDate <= date
		GROUP BY Category
		) as AlmostCategoryBalance
GROUP BY Category;
END;

-- Total Spent Between Dates
DROP PROCEDURE IF EXISTS SpentBetweenDates;
CREATE PROCEDURE SpentBetweenDates(fromDate DATE, toDate DATE)
BEGIN
SELECT SUM(transactionAmt) as Spent
FROM transaction
WHERE transactionAmt < 0 
	AND (transactionDate BETWEEN fromDate AND toDate)
    AND NOT categoryID = 2;
END;

-- Total Income Between Dates
DROP PROCEDURE IF EXISTS IncomeBetweenDates;
CREATE PROCEDURE IncomeBetweenDates(fromDate DATE, toDate DATE)
BEGIN
SELECT SUM(transactionAmt) as Income
FROM transaction
WHERE transactionAmt > 0 
	AND (transactionDate BETWEEN fromDate AND toDate)
    AND NOT categoryID = 2;
END;

-- Category Activity Between Dates
DROP PROCEDURE IF EXISTS CategoryActivityBetweenDates;
CREATE PROCEDURE CategoryActivityBetweenDates(fromDate DATE, toDate DATE)
BEGIN
SELECT  t.categoryID, SUM(transactionAmt) as Activity
FROM transaction t
	join category c
    on t.categoryID = c.categoryID
    join account a
    on t.accountID = a.accountID
    left join vendor v
    on t.vendorID = v.vendorID
WHERE NOT (t.categoryID = 2) 
	AND transactionDate BETWEEN fromDate AND toDate
GROUP BY t.categoryID;
END;

-- Category Total Budgeted Between Dates //TODO: order should be on category id
DROP PROCEDURE IF EXISTS CategoryTotalBudgetedBetweenDates;
CREATE PROCEDURE CategoryTotalBudgetedBetweenDates(fromDate DATE, toDate DATE)
BEGIN
SELECT categoryID, SUM(Activity) AS "Total Budgeted", Category
FROM (	SELECT categoryID, SUM(catTranAmt) as Activity, tC.categoryName as Category
		FROM categoryTransfer cT
			join category tC
			on cT.toCategoryID = tC.categoryID
		WHERE catTranDate BETWEEN fromDate AND toDate
		GROUP BY Category, categoryID
			UNION ALL
		SELECT categoryID, SUM(catTranAmt)*-1 as Activity, fC.categoryName as Category
		FROM categoryTransfer cT
			join category fC
			on cT.fromCategoryID = fC.categoryID
		WHERE catTranDate BETWEEN fromDate AND toDate
		GROUP BY Category, categoryID
	  ) as AlmostCategoryBalances
GROUP BY Category, categoryID;
END;

-- Dashboard Table at a given date 
DROP PROCEDURE IF EXISTS getDashboardTable;
CREATE PROCEDURE getDashboardTable(dateMonth DATE)
BEGIN
SET @toDate = LAST_DAY(dateMonth), @fromDate = DATE_SUB(dateMonth, INTERVAL DAYOFMONTH(dateMonth)-1 DAY);
SELECT dateMonth as Date, @fromDate as "Start Date", @toDate as "End Date";
SELECT category.categoryID, category.catGroupID, category.categoryHidden, category.categoryDeleted, category.categoryName as Envelope, cB.Balance, Activity, totalBudgeted as "Total Budgeted",
	category.categoryBudget, freq.timeOpLength, freq.timeOpName
FROM category
LEFT JOIN timeOptions freq
ON category.timeOpID = freq.timeOpID
LEFT JOIN
(SELECT  t.categoryID, SUM(transactionAmt) as Activity
FROM transaction t
join category c
	on t.categoryID = c.categoryID
	join account a
	on t.accountID = a.accountID
	left join vendor v
	on t.vendorID = v.vendorID
WHERE NOT (t.categoryID = 2) 
AND transactionDate BETWEEN @fromDate AND @toDate
GROUP BY t.categoryID) as activityTable
ON category.categoryID = activityTable.categoryID
LEFT JOIN
(SELECT categoryID, SUM(Activity) AS totalBudgeted
FROM (	SELECT categoryID, SUM(catTranAmt) as Activity
	FROM categoryTransfer cT
		join category tC
		on cT.toCategoryID = tC.categoryID
	WHERE catTranDate BETWEEN @fromDate AND @toDate
	GROUP BY categoryID
		UNION ALL
	SELECT categoryID, SUM(catTranAmt)*-1 as Activity
	FROM categoryTransfer cT
		join category fC
		on cT.fromCategoryID = fC.categoryID
	WHERE catTranDate BETWEEN @fromDate AND @toDate
	GROUP BY categoryID) as AlmostCategoryBalances
GROUP BY categoryID) as totalBudgetedTable
ON category.categoryID = totalBudgetedTable.categoryID
LEFT JOIN 
(SELECT categoryID, SUM(Activity) as Balance
FROM	(SELECT  c.categoryID, SUM(transactionAmt) as Activity
		 FROM transaction t
			join category c
			on t.categoryID = c.categoryID
			join account a
			on t.accountID = a.accountID
			left join vendor v
			on t.vendorID = v.vendorID
		 WHERE NOT (t.categoryID = 2) 
			AND transactionDate <= @toDate
		 GROUP BY c.categoryID
				UNION ALL
		SELECT  tC.categoryID, SUM(catTranAmt) as Activity
		FROM categoryTransfer cT
			join category tC
			on cT.toCategoryID = tC.categoryID
		WHERE catTranDate <= @toDate
		GROUP BY tC.categoryID
				UNION ALL
		SELECT  fC.categoryID, SUM(catTranAmt)*-1 as Activity
		FROM categoryTransfer cT
			join category fC
			on cT.fromCategoryID = fC.categoryID
		WHERE catTranDate <= @toDate
		GROUP BY fC.categoryID
		) as AlmostCategoryBalance
GROUP BY categoryID) as cB
ON category.categoryID = cB.categoryID
WHERE (NOT category.categoryID = 2) AND (NOT category.categoryDeleted = 1) AND (NOT category.categoryHidden = 1)
ORDER BY catGroupID, categoryID;
SELECT * FROM catGroup;
END;