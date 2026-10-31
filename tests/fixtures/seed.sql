-- Test seed data, loaded by the setup project after the backend has created
-- the schema. Everything is dated around TEST_NOW (2022-12-20) in
-- support/config.cjs; changing either changes the expected values and
-- screenshots.
--
-- Built-in rows from setupDatabase.sql:
--   catGroup 1 'Built-in', 2 'No Group'
--   category 1 'Available to Budget', 2 'Account Transfer'
--   timeOptions 1 Yearly, 2 Monthly, 3 Bi-Weekly, 4 Weekly, 5 Daily

-- A $2,100 paycheque every two weeks, so auto transfers split each budget
-- over two paycheques a month
UPDATE category SET timeOpID = 3, categoryBudget = 2100.00 WHERE categoryID = 1;

INSERT INTO account (accountID, accountName, accountHidden) VALUES
(1, 'Chequing', 0),
(2, 'Savings', 0),
(3, 'Cash', 0),
(4, 'Old Credit Card', 1);

INSERT INTO catGroup (catGroupID, catGroupName) VALUES
(3, 'Housing'),
(4, 'Everyday'),
(5, 'Savings Goals');

INSERT INTO category (categoryID, categoryName, categoryHidden, categoryDeleted, categoryBudget, timeOpID, categoryDate, catGroupID) VALUES
(3, 'Rent',           0, 0, 1200.00, 2, NULL, 3),
(4, 'Internet',       0, 0,   80.00, 2, NULL, 3),
(5, 'Groceries',      0, 0,  450.00, 2, NULL, 4),
(6, 'Dining Out',     0, 0,  120.00, 2, NULL, 4),
(7, 'Vacation',       0, 0,  150.00, 2, NULL, 5),
(8, 'Emergency Fund', 0, 0,  100.00, 2, NULL, 5),
(9, 'Old Hobby',      1, 0,    0.00, 2, NULL, 4);

INSERT INTO vendor (vendorID, vendorName, vendorDeleted) VALUES
(1, 'FreshMart',          0),
(2, 'Lakeside Bistro',    0),
(3, 'Northwind Internet', 0),
(4, 'Closed Diner',       1);

INSERT INTO transaction (transactionDate, transactionAmt, categoryID, accountID, vendorID, transactionMemo, transactionPending) VALUES
-- Opening balances
('2022-09-01',  3000.00, 1, 1, NULL, 'Opening balance', 0),
('2022-09-01', 10000.00, 1, 2, NULL, 'Opening balance', 0),
('2022-09-01',   200.00, 1, 3, NULL, 'Opening balance', 0),
('2022-09-01',  -150.00, 1, 4, NULL, 'Opening balance', 0),
-- Paycheques
('2022-09-15',  2100.00, 1, 1, NULL, 'Paycheque', 0),
('2022-09-30',  2100.00, 1, 1, NULL, 'Paycheque', 0),
('2022-10-14',  2100.00, 1, 1, NULL, 'Paycheque', 0),
('2022-10-28',  2100.00, 1, 1, NULL, 'Paycheque', 0),
('2022-11-11',  2100.00, 1, 1, NULL, 'Paycheque', 0),
('2022-11-25',  2100.00, 1, 1, NULL, 'Paycheque', 0),
('2022-12-09',  2100.00, 1, 1, NULL, 'Paycheque', 0),
-- Housing
('2022-09-01', -1200.00, 3, 1, NULL, 'September rent', 0),
('2022-10-01', -1200.00, 3, 1, NULL, 'October rent', 0),
('2022-11-01', -1200.00, 3, 1, NULL, 'November rent', 0),
('2022-12-01', -1200.00, 3, 1, NULL, 'December rent', 0),
('2022-09-05',   -80.00, 4, 1, 3, NULL, 0),
('2022-10-05',   -80.00, 4, 1, 3, NULL, 0),
('2022-11-05',   -80.00, 4, 1, 3, NULL, 0),
('2022-12-05',   -80.00, 4, 1, 3, NULL, 0),
-- Everyday
('2022-09-10',  -132.45, 5, 1, 1, 'Weekly shop', 0),
('2022-09-24',  -118.20, 5, 1, 1, 'Weekly shop', 0),
('2022-10-08',  -141.07, 5, 1, 1, 'Weekly shop', 0),
('2022-10-22',  -109.93, 5, 3, 1, 'Farmers market', 0),
('2022-11-05',  -155.60, 5, 1, 1, 'Weekly shop', 0),
('2022-11-19',  -126.34, 5, 1, 1, 'Weekly shop', 0),
('2022-12-03',  -138.88, 5, 1, 1, 'Weekly shop', 0),
('2022-12-17',  -161.12, 5, 1, 1, 'Holiday baking', 0),
('2022-09-16',   -54.30, 6, 1, 2, 'Birthday dinner', 0),
('2022-10-21',   -38.75, 6, 3, 2, NULL, 0),
('2022-11-18',   -61.40, 6, 1, 2, 'Team lunch', 0),
('2022-12-19',   -42.18, 6, 1, 2, 'Pending card charge', 1),
('2022-09-12',   -45.00, 9, 4, 4, 'Old hobby supplies', 0),
-- Account transfer between Chequing and Savings
('2022-11-26',  -500.00, 2, 1, NULL, 'Move to savings', 0),
('2022-11-26',   500.00, 2, 2, NULL, 'Move to savings', 0);

INSERT INTO categoryTransfer (catTranDate, catTranAmt, fromCategoryID, toCategoryID, catTranMemo, catTranAutoTran) VALUES
-- Fully funded September to November
('2022-09-01', 1200.00, 1, 3, NULL, NULL),
('2022-09-01',   80.00, 1, 4, NULL, NULL),
('2022-09-01',  450.00, 1, 5, NULL, NULL),
('2022-09-01',  120.00, 1, 6, NULL, NULL),
('2022-09-01',  150.00, 1, 7, NULL, NULL),
('2022-09-01',  100.00, 1, 8, NULL, NULL),
('2022-10-01', 1200.00, 1, 3, NULL, NULL),
('2022-10-01',   80.00, 1, 4, NULL, NULL),
('2022-10-01',  450.00, 1, 5, NULL, NULL),
('2022-10-01',  120.00, 1, 6, NULL, NULL),
('2022-10-01',  150.00, 1, 7, NULL, NULL),
('2022-10-01',  100.00, 1, 8, NULL, NULL),
('2022-11-01', 1200.00, 1, 3, NULL, NULL),
('2022-11-01',   80.00, 1, 4, NULL, NULL),
('2022-11-01',  450.00, 1, 5, NULL, NULL),
('2022-11-01',  120.00, 1, 6, NULL, NULL),
('2022-11-01',  150.00, 1, 7, NULL, NULL),
('2022-11-01',  100.00, 1, 8, NULL, NULL),
-- December: only the first of two auto transfers has run, so half of each
-- budget is still pending
('2022-12-01',  600.00, 1, 3, 'Auto Transfer 1', 1),
('2022-12-01',   40.00, 1, 4, 'Auto Transfer 1', 1),
('2022-12-01',  225.00, 1, 5, 'Auto Transfer 1', 1),
('2022-12-01',   60.00, 1, 6, 'Auto Transfer 1', 1),
('2022-12-01',   75.00, 1, 7, 'Auto Transfer 1', 1),
('2022-12-01',   50.00, 1, 8, 'Auto Transfer 1', 1),
-- A one-off move between envelopes
('2022-11-20',   30.00, 5, 6, 'Extra', NULL);

INSERT INTO netWorthCategory (netWorthCatID, netWorthCatName, netWorthCatHidden, netWorthCatDeleted) VALUES
(1, 'Home',        0, 0),
(2, 'Mortgage',    0, 0),
(3, 'Investments', 0, 0),
(4, 'Old Car',     1, 0);

-- Point-in-time values; the NetWorthReport view sums them per category per month
INSERT INTO netWorth (netWorthDate, netWorthAmt, netWorthMemo, netWorthCatID) VALUES
('2022-09-30',  450000.00, 'Appraisal',     1),
('2022-10-31',  450000.00, NULL,            1),
('2022-11-30',  452000.00, NULL,            1),
('2022-12-15',  455000.00, 'Appraisal',     1),
('2022-09-30', -320000.00, NULL,            2),
('2022-10-31', -318900.00, NULL,            2),
('2022-11-30', -317800.00, NULL,            2),
('2022-12-15', -316700.00, NULL,            2),
('2022-09-30',   41250.00, NULL,            3),
('2022-10-31',   42010.50, NULL,            3),
('2022-11-30',   40875.25, NULL,            3),
('2022-12-15',   43420.80, 'Year end',      3),
('2022-09-30',    6000.00, 'Sold in October', 4);
