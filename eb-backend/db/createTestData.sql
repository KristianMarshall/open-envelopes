-- accountID, accountName, accountHidden
INSERT INTO account VALUES 
(0, 'Spending', 	DEFAULT),
(0, 'Savings', 		DEFAULT),
(0, 'Cash', 		DEFAULT);

-- catGroupID, catGroupName
INSERT INTO catGroup VALUES 
(0, 'Expenses'),
(0, 'Spending Money'),
(0, 'Bills'),
(0, 'Car Bills'),
(0, 'Long-Term Funds'),
(0, 'Giving');

-- categoryID, categoryName, categoryHidden, categoryBudget, categoryTime, categoryDate, catGroupID
INSERT INTO category VALUES 
(0, 'Dining Out', 			DEFAULT, 100,		 3, NULL, 2),
(0, 'Fun Money', 			DEFAULT,  75,		 3, NULL, 3),
(0, 'Electric Bill', 		DEFAULT, 150,		 2, NULL, 4),
(0, 'Car Loan', 			DEFAULT, 118.04,	 3, NULL, 5),
(0, 'Vacation', 			DEFAULT, 200,		 3, NULL, 6),
(0, 'Groceries', 			DEFAULT, 200,		 3, NULL, 2),
(0, 'Rent', 				DEFAULT, 1040.72,	 3, NULL, 2),
(0, 'Emergency Fund', 		DEFAULT, 75,		 3, NULL, 6),
(0, 'Internet', 			DEFAULT, 101.64,	 2, NULL, 4);

-- vendorID, vendorName
INSERT INTO vendor VALUES
(0, 'East Side Marios'),
(0, 'Walmart'),
(0, 'Taco Bell');

-- transactionID, transactionDate, transactionAmt, categoryID, accountID, vendorID, transactionMemo, transactionPending
INSERT INTO transaction VALUES
(0,	'2022-01-01', 2000, 	 1, 1, NULL, 	'Start of Budget',	DEFAULT),
(0,	'2022-01-01', 8000, 	 1, 2, NULL, 	'Start of Budget',	DEFAULT),
(0,	'2022-01-25', -50.00,	 3, 1, 1, 		'Date Night',		DEFAULT),
(0,	'2022-01-27', -75.23, 	 8, 1, 2, 		'Few Things', 		DEFAULT),
(0,	'2022-01-30', -45.27, 	 4, 1, NULL, 	'game', 			DEFAULT),
(0,	'2022-02-01', -1040.38,  9, 1, NULL, 	'Rent', 			DEFAULT),
(0,	'2022-02-02', -250, 	 2, 1, NULL, 	'Move to savings', 	DEFAULT),
(0,	'2022-02-02', 250, 		 2, 2, NULL, 	'Move to savings', 	DEFAULT),
(0,	'2022-02-01', -15.72, 	 3, 1, 3, 		NULL,			 	DEFAULT),
(0,	'2022-02-01', 1423.58, 	 1, 1, NULL, 	'Paycheque', 		DEFAULT),
(0,	'2022-12-15', -18.37, 	 3, 1, 3, 		NULL,			 	1),
(0,	'2022-12-17', -75.48, 	 5, 1, NULL, 	NULL,			 	DEFAULT);

-- catTranID, catTranDate, catTranAmt, fromCategoryID, toCategoryID, catTranMemo
INSERT INTO categoryTransfer VALUES
(0, '2022-01-01', 1040.38,  1,  9, NULL),
(0, '2022-01-01', 100,  	1,  3, NULL),
(0, '2022-01-01', 250,  	1,  8, NULL),
(0, '2022-01-01', 150,  	1,  4, NULL),
(0, '2022-02-01', 25,  		4,  5, NULL),
(0, '2022-02-02', 25,  		4,  5, NULL),
(0, '2022-02-01', 150,  	1, 	5, NULL),
(0, '2022-12-10', 2000,  	1, 10, NULL),
(0, '2022-12-05', 82,  		1, 	6, NULL),
(0, '2022-02-01', 1040.38,  1, 	9, NULL);