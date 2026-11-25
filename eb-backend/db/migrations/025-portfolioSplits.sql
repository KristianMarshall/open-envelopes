-- Stock splits. A Split activity multiplies an account's shares of a
-- security by its ratio, new shares for old (2 and 1 for a 2-for-1, 1 and 10
-- for a 1-for-10 reverse split), and has no CAD amount.
ALTER TABLE portfolioActivity
    MODIFY activityType ENUM('buy', 'sell', 'deposit', 'withdrawal', 'dividend', 'split') NOT NULL,
    ADD COLUMN activitySplitNew SMALLINT UNSIGNED NULL AFTER activityPrice,
    ADD COLUMN activitySplitOld SMALLINT UNSIGNED NULL AFTER activitySplitNew;

-- The splits Yahoo lists, saved by the price refresh, for the page's note
-- about a split that has no Split activity
CREATE TABLE securitySplit (
    securityID MEDIUMINT NOT NULL,
    splitDate DATE NOT NULL,
    splitNew SMALLINT UNSIGNED NOT NULL,
    splitOld SMALLINT UNSIGNED NOT NULL,
    PRIMARY KEY (securityID, splitDate),
    FOREIGN KEY (securityID) REFERENCES security(securityID)
);

-- Saved closes are now the real prices of their day. Yahoo's are adjusted
-- for the splits after them, and a close fetched after a split was saved
-- divided by its ratio. The next refresh backfills every security from a
-- week before its first activity, un-adjusted, and saves its splits. Prices
-- typed by hand stay.
DELETE FROM securityPrice WHERE NOT priceManual;
