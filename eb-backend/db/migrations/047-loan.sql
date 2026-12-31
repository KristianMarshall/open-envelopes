-- Loans (docs/code/loans.md): a Net Worth liability whose balance is worked out
-- from its latest entry, one payment at a time. loanPayday is any one payment
-- date; the others follow from it and loanFrequency (payments a year).
CREATE TABLE loan
(
	netWorthCatID		MEDIUMINT 		NOT NULL	PRIMARY KEY,
		CONSTRAINT	loan_fk_netWorthCategory
		FOREIGN KEY(netWorthCatID)
		REFERENCES netWorthCategory(netWorthCatID),
	loanKind			ENUM('fixedMortgage', 'variableMortgage', 'other')	NOT NULL,
	loanRate			DECIMAL(6, 3)	NOT NULL, -- percent a year
	loanPayment			DECIMAL(12, 2)	NOT NULL,
	loanFrequency		SMALLINT		NOT NULL, -- 12, 24, 26 or 52
	loanPayday			DATE			NOT NULL
);
