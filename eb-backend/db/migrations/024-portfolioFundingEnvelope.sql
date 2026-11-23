-- An investment account can be funded by one envelope: every transaction in
-- that envelope then counts as a deposit or withdrawal of the account. Nothing
-- is copied; the Portfolio reads the transactions (readActivities).
ALTER TABLE portfolioAccount
    ADD COLUMN fundingCategoryID MEDIUMINT NULL AFTER netWorthCatID,
    ADD UNIQUE KEY portfolioAccount_funding (fundingCategoryID),
    ADD FOREIGN KEY (fundingCategoryID) REFERENCES category(categoryID);
