-- A trade's typed CAD amount no longer stays as an override: it works out
-- the rate of a USD trade (|amount| / (fill + fee) for a buy, / (fill - fee)
-- for a sale) or the fee of a CAD one (|amount| - fill for a buy, fill -
-- |amount| for a sale), and the amount is what those give. The fill is the
-- broker's fill amount, else shares x price. The rows typed before this keep
-- their amount and get the rate or fee it works out to, except a CAD trade
-- whose fee would be negative (an amount below the fill, e.g. the price
-- typed as the amount): its amount is worked out from the fill instead.

-- A USD trade's rate from its typed amount (a sale whose fee leaves nothing
-- to convert is left as it is)
UPDATE portfolioActivity a
JOIN security s ON s.securityID = a.securityID
SET a.activityConversionRate = ROUND(ABS(a.activityAmount) / (
        COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice)
        + IF(a.activityType = 'buy', 1, -1) * COALESCE(a.activityFee, 0)), 6)
WHERE a.activityAmountManual AND s.securityCurrency = 'USD'
  AND a.activityType IN ('buy', 'sell') AND a.activityAmount IS NOT NULL
  AND COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice)
      + IF(a.activityType = 'buy', 1, -1) * COALESCE(a.activityFee, 0) > 0;

-- A CAD trade's fee from its typed amount, where that isn't negative
UPDATE portfolioActivity a
JOIN security s ON s.securityID = a.securityID
SET a.activityFee = ROUND(IF(a.activityType = 'buy',
        ABS(a.activityAmount) - COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice),
        COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice) - ABS(a.activityAmount)), 2)
WHERE a.activityAmountManual AND s.securityCurrency = 'CAD'
  AND a.activityType IN ('buy', 'sell') AND a.activityAmount IS NOT NULL
  AND ROUND(IF(a.activityType = 'buy',
        ABS(a.activityAmount) - COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice),
        COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice) - ABS(a.activityAmount)), 2) >= 0;

-- Where it is negative, the typed amount goes: the amount is worked out from
-- the fill and the fee the row has
UPDATE portfolioActivity a
JOIN security s ON s.securityID = a.securityID
SET a.activityAmount = ROUND(IF(a.activityType = 'buy', -1, 1) * (
        COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice)
        + IF(a.activityType = 'buy', 1, -1) * COALESCE(a.activityFee, 0)), 2)
WHERE a.activityAmountManual AND s.securityCurrency = 'CAD'
  AND a.activityType IN ('buy', 'sell') AND a.activityAmount IS NOT NULL
  AND ROUND(IF(a.activityType = 'buy',
        ABS(a.activityAmount) - COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice),
        COALESCE(a.activityNativeAmount, a.activityQuantity * a.activityPrice) - ABS(a.activityAmount)), 2) < 0;

ALTER TABLE portfolioActivity DROP COLUMN activityAmountManual;
