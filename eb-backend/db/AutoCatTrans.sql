-- The transfers "Got Paid" makes. Takes one value: the user's local date
-- (yyyy-MM-dd), used for the transfers' date and for "this month". The
-- result is the last statement.
--
-- Each envelope gets its shortfall for the month (its budget as a monthly
-- amount minus what was moved in this month, "Extra" transfers excluded)
-- divided by the paycheques left this month. When none are left, it gets the
-- whole shortfall. Envelopes that are full or over budget get nothing, and
-- hidden and deleted envelopes are skipped.
SET @today = CAST(? AS DATE);
SET @monthStart = DATE_FORMAT(@today, '%Y-%m-01');
SET @nextMonthStart = @monthStart + INTERVAL 1 MONTH;
SET
	@numOfPaycheques = IFNULL((
		SELECT catTranAutoTran FROM categoryTransfer
		WHERE catTranDate >= @monthStart AND catTranDate < @nextMonthStart AND (NOT catTranAutoTran IS NULL)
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

SELECT
	CAST(@today AS DATE) AS catTranDate,
	ROUND(
		(ROUND(IFNULL(category.categoryBudget, 0) * IFNULL(timeOptions.timeOpLength, 12) / 12, 2) - IFNULL(budgeted.totalBudgeted, 0))
		/ GREATEST(IFNULL(@paychequesLeft, 1), 1),
	2) AS catTranAmt,
	1 AS fromCategoryID,
	category.categoryID AS toCategoryID,
	CONCAT('Auto Transfer ', @numOfPaycheques + 1) AS catTranMemo,
	@numOfPaycheques + 1 AS catTranAutoTran,
	0 AS catTranExtra
FROM category
LEFT JOIN timeOptions
	ON category.timeOpID = timeOptions.timeOpID
LEFT JOIN (
	SELECT categoryID, SUM(amount) AS totalBudgeted
	FROM (
		SELECT toCategoryID AS categoryID, catTranAmt AS amount
		FROM categoryTransfer
		WHERE catTranDate >= @monthStart AND catTranDate < @nextMonthStart AND NOT catTranExtra
		UNION ALL
		SELECT fromCategoryID, catTranAmt * -1
		FROM categoryTransfer
		WHERE catTranDate >= @monthStart AND catTranDate < @nextMonthStart AND NOT catTranExtra
	) AS moved
	GROUP BY categoryID
) AS budgeted
	ON budgeted.categoryID = category.categoryID
WHERE NOT category.categoryID = 1
	AND NOT category.categoryHidden
	AND NOT category.categoryDeleted
HAVING catTranAmt > 0
ORDER BY category.categoryID;
