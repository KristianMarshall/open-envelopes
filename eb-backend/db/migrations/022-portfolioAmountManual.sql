-- A trade's CAD amount is now worked out from its fill unless one was typed:
-- (shares x price + fee) x rate for a buy, (shares x price - fee) x rate for
-- a sale, with the broker's fill amount in place of shares x price where
-- given. activityAmountManual marks a typed amount, and
-- activityConversionRate is the rate used: CAD per USD for a USD security,
-- none for a CAD one (its rate is 1) or for anything but a trade.
ALTER TABLE portfolioActivity
    ADD COLUMN activityAmountManual BOOLEAN NOT NULL DEFAULT 0 AFTER activityAmount;

UPDATE portfolioActivity a
LEFT JOIN security s ON s.securityID = a.securityID
SET a.activityConversionRate = NULL
WHERE a.activityType NOT IN ('buy', 'sell') OR s.securityCurrency = 'CAD';

-- A USD trade without a rate gets the USD/CAD close on its date, or the
-- newest of the week before
UPDATE portfolioActivity a
JOIN security s ON s.securityID = a.securityID
SET a.activityConversionRate = (
    SELECT r.rateToCad FROM fxRate r
    WHERE r.rateCurrency = 'USD' AND r.rateDate <= a.activityDate
      AND r.rateDate >= a.activityDate - INTERVAL 7 DAY
    ORDER BY r.rateDate DESC LIMIT 1)
WHERE s.securityCurrency = 'USD' AND a.activityType IN ('buy', 'sell')
  AND a.activityConversionRate IS NULL;

-- An amount that differs from the worked-out one (or can't be compared, for
-- want of a rate) was typed, and stays
UPDATE portfolioActivity a
JOIN security s ON s.securityID = a.securityID
SET a.activityAmountManual = 1
WHERE a.activityType IN ('buy', 'sell') AND a.activityAmount IS NOT NULL
  AND (s.securityCurrency = 'USD' AND a.activityConversionRate IS NULL
       OR a.activityAmount <> ROUND(
           IF(a.activityType = 'buy', -1, 1)
           * (COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice)
              + IF(a.activityType = 'buy', 1, -1) * COALESCE(a.activityFee, 0))
           * IF(s.securityCurrency = 'USD', a.activityConversionRate, 1), 2));

-- A trade without an amount (a USD one not converted yet) gets the
-- worked-out one where its rate is known; the rest get one when next saved
UPDATE portfolioActivity a
JOIN security s ON s.securityID = a.securityID
SET a.activityAmount = ROUND(
        IF(a.activityType = 'buy', -1, 1)
        * (COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice)
           + IF(a.activityType = 'buy', 1, -1) * COALESCE(a.activityFee, 0))
        * IF(s.securityCurrency = 'USD', a.activityConversionRate, 1), 2)
WHERE a.activityType IN ('buy', 'sell') AND a.activityAmount IS NULL
  AND (s.securityCurrency = 'CAD' OR a.activityConversionRate IS NOT NULL);
