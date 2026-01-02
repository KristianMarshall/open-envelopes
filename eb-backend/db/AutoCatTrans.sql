SET 
	@numOfPaycheques = IFNULL((
		SELECT catTranAutoTran FROM categoryTransfer 
		WHERE month(catTranDate) = month(CURDATE()) AND year(catTranDate) = year(CURDATE()) AND (NOT catTranAutoTran IS NULL)
		ORDER BY catTranDate DESC, catTranID DESC
		LIMIT 1
	), 0);
SET	
	@paychequesLeft = (
		SELECT FLOOR(timeOpLength/12) FROM category
		JOIN timeOptions
		ON category.timeOpID = timeOptions.timeOpID
		WHERE category.categoryID = 1
	)-@numOfPaycheques;

-- INSERT INTO categoryTransfer(catTranDate, catTranAmt, fromCategoryID, toCategoryID, catTranMemo, catTranAutoTran)

SELECT CURDATE() as catTranDate, (ROUND((categoryBudget-totalBudgeted)/IF(@paychequesLeft = 0, 1, @paychequesLeft), 2)) as catTranAmt, 1 as fromCategoryID, category.categoryID as toCategoryID, CONCAT("Auto Transfer ", @numOfPaycheques+1) as catTranMemo, @numOfPaycheques+1 as catTranAutoTran 
FROM category 
JOIN
(SELECT category.categoryID, IFNULL(SUM(totalBudgeted), 0) as totalBudgeted FROM category
LEFT JOIN
(SELECT categoryID, SUM(catTranAmt) as totalBudgeted
	FROM categoryTransfer cT
		join category tC
		on cT.toCategoryID = tC.categoryID
	WHERE catTranDate >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND (NOT catTranMemo = "Extra" OR catTranMemo IS NULL)
	GROUP BY categoryID
		UNION ALL
SELECT categoryID, SUM(catTranAmt)*-1 as Activity
	FROM categoryTransfer cT
		join category fC
		on cT.fromCategoryID = fC.categoryID
	WHERE catTranDate >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND (NOT catTranMemo = "Extra" OR catTranMemo IS NULL) 
	GROUP BY categoryID) as almostTotalBudgeted
ON category.categoryID = almostTotalBudgeted.categoryID
GROUP BY categoryID
HAVING totalBudgeted >= 0) as categoryBalance
ON categoryBalance.categoryID = category.categoryID
WHERE NOT category.categoryID = 1
HAVING catTranAmt > 0
ORDER BY category.categoryID;