-- The CSV import (docs/features/csv-import.md). accountBalanceDate is the day
-- an account's balance was entered: transactions from before it are history and
-- correct the starting balance (db/queries/StartingBalance.queries.js), which
-- can move the starting transaction's own date back.
ALTER TABLE account ADD COLUMN accountBalanceDate DATE NULL AFTER endTransactionID;

UPDATE account a
  JOIN transaction t ON t.transactionID = a.startTransactionID
SET a.accountBalanceDate = t.transactionDate;

-- What a bank's file looked like and how it was read, to know the next one
CREATE TABLE importFile
(
	accountID			MEDIUMINT		NOT NULL,
		CONSTRAINT	importFile_fk_account
		FOREIGN KEY(accountID)
		REFERENCES account(accountID) ON DELETE CASCADE,
	importFileShape		VARCHAR(500)	NOT NULL,
	importFileChoices	VARCHAR(2000)	NOT NULL,
	PRIMARY KEY (accountID, importFileShape)
);
