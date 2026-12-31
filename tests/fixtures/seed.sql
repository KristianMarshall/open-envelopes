-- Test seed data, loaded by the setup project after the backend has created
-- the schema. Everything is dated around TEST_NOW (2022-12-20) in
-- support/config.cjs; changing either changes the expected values and
-- screenshots.
--
-- Built-in rows from setupDatabase.sql:
--   catGroup 1 'Built-in', 2 'No Group'
--   category 1 'Available to Budget', 2 'Account Transfer'
--   timeOptions 1 Yearly, 2 Monthly, 3 Bi-Weekly, 4 Weekly, 5 Daily, 6 Semi-Monthly

-- A $2,100 paycheque every two weeks, so auto transfers split each budget
-- over two paycheques a month
-- (payDateAsked: "Is this your regular payday?" isn't asked, except by the tests that reset it)
UPDATE category SET timeOpID = 3, categoryBudget = 2100.00, payBonus = 0, payDateAsked = 1 WHERE categoryID = 1;

-- The next steps that need nothing seeded (a second user, the installed app, updates): skipped, so the checklist has nothing left
UPDATE appSettings SET setupSkipped = 'assistant,theme,invite,install,updates' WHERE appSettingsID = 1;

-- Cash is left out of net worth; every other account counts, hidden or not
-- Checked against the bank 3 days ago, too long ago (orange) and never
INSERT INTO account (accountID, accountName, accountHidden, accountInNetWorth, accountCheckedDate) VALUES
(1, 'Chequing', 0, 1, '2022-12-17'),
(2, 'Savings', 0, 1, '2022-11-08'),
(3, 'Cash', 0, 0, NULL),
(4, 'Old Credit Card', 1, 1, NULL);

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

INSERT INTO categoryTransfer (catTranDate, catTranAmt, fromCategoryID, toCategoryID, catTranMemo, catTranAutoTran, catTranExtra) VALUES
-- Fully funded September to November
('2022-09-01', 1200.00, 1, 3, NULL, NULL, 0),
('2022-09-01',   80.00, 1, 4, NULL, NULL, 0),
('2022-09-01',  450.00, 1, 5, NULL, NULL, 0),
('2022-09-01',  120.00, 1, 6, NULL, NULL, 0),
('2022-09-01',  150.00, 1, 7, NULL, NULL, 0),
('2022-09-01',  100.00, 1, 8, NULL, NULL, 0),
('2022-10-01', 1200.00, 1, 3, NULL, NULL, 0),
('2022-10-01',   80.00, 1, 4, NULL, NULL, 0),
('2022-10-01',  450.00, 1, 5, NULL, NULL, 0),
('2022-10-01',  120.00, 1, 6, NULL, NULL, 0),
('2022-10-01',  150.00, 1, 7, NULL, NULL, 0),
('2022-10-01',  100.00, 1, 8, NULL, NULL, 0),
('2022-11-01', 1200.00, 1, 3, NULL, NULL, 0),
('2022-11-01',   80.00, 1, 4, NULL, NULL, 0),
('2022-11-01',  450.00, 1, 5, NULL, NULL, 0),
('2022-11-01',  120.00, 1, 6, NULL, NULL, 0),
('2022-11-01',  150.00, 1, 7, NULL, NULL, 0),
('2022-11-01',  100.00, 1, 8, NULL, NULL, 0),
-- December: only the first of two auto transfers has run, so half of each
-- budget is still pending
('2022-12-01',  600.00, 1, 3, 'Auto Transfer 1', 1, 0),
('2022-12-01',   40.00, 1, 4, 'Auto Transfer 1', 1, 0),
('2022-12-01',  225.00, 1, 5, 'Auto Transfer 1', 1, 0),
('2022-12-01',   60.00, 1, 6, 'Auto Transfer 1', 1, 0),
('2022-12-01',   75.00, 1, 7, 'Auto Transfer 1', 1, 0),
('2022-12-01',   50.00, 1, 8, 'Auto Transfer 1', 1, 0),
-- A one-off move between envelopes, marked Extra so Got Paid ignores it
('2022-11-20',   30.00, 5, 6, 'Extra', NULL, 1);

-- Assets and liabilities entered by hand. Hidden Old Car was sold in October
-- and Defunct Fund is deleted, so its entry is kept but never shown or counted
INSERT INTO netWorthCategory (netWorthCatID, netWorthCatName, netWorthCatType, netWorthCatHidden, netWorthCatDeleted) VALUES
(1, 'Home',          'asset',     0, 0),
(2, 'Mortgage',      'liability', 0, 0),
(3, 'Investments',   'asset',     0, 0),
(4, 'Old Car',       'asset',     1, 0),
(5, 'Savings Bonds', 'asset',     0, 0),
(6, 'Student Loan',  'liability', 0, 0),
(7, 'Defunct Fund',  'asset',     0, 1);

-- Each entry is the item's signed balance on its date (a liability's is
-- negative, as what is owed) and counts until the next entry, so a month
-- without one repeats the last: Home and Mortgage skip October, Savings Bonds
-- were last updated before the year began and Student Loan only changes in
-- March and August. The Old Car's 0 records its sale
INSERT INTO netWorth (netWorthDate, netWorthAmt, netWorthMemo, netWorthCatID) VALUES
('2022-09-30',  450000.00, 'Appraisal', 1),
('2022-12-15',  455000.00, 'Appraisal', 1),
('2022-09-30', -320000.00, NULL,        2),
('2022-11-30', -317800.00, NULL,        2),
('2022-12-15', -316700.00, NULL,        2),
('2022-09-30',   41250.00, NULL,        3),
('2022-11-30',   40875.25, NULL,        3),
('2022-12-15',   43420.80, 'Year end',  3),
('2022-09-30',    6000.00, 'Valued',    4),
('2022-10-31',       0.00, 'Sold',      4),
('2021-06-30',    2500.00, 'Bought',    5),
('2022-03-31',  -12000.00, NULL,        6),
('2022-08-31',  -10500.00, NULL,        6),
('2022-09-30',   99999.00, NULL,        7);

-- A small portfolio: a TFSA and an RRSP holding a CAD ETF and a USD stock.
-- The TFSA's AAPL sale on Dec 12 is booked in CAD on Dec 21, after TEST_NOW,
-- so its proceeds are pending cash. Both accounts are complete (every CAD
-- amount is known) and neither is linked to a Net Worth item.
INSERT INTO portfolioAccount (portfolioAccountID, portfolioAccountName) VALUES
(1, 'TFSA'),
(2, 'RRSP');

-- Fetched "half an hour ago", with closes up to TEST_NOW, so a refresh that
-- isn't forced fetches nothing; a forced one replaces the last week of
-- closes with the mock's (160, and 1.4 for USD/CAD)
INSERT INTO security (securityID, securitySymbol, securityName, securityCurrency, securityType, securityPricesFetched) VALUES
(1, 'XEQT.TO', 'iShares Core Equity ETF Portfolio', 'CAD', 'ETF',    '2022-12-20 11:30:00'),
(2, 'AAPL',    'Apple Inc.',                        'USD', 'EQUITY', '2022-12-20 11:30:00');

-- The CAD trades' amounts are worked out from the fill and fee; the AAPL
-- trades' were typed to match the broker, so their rate is the one those
-- amounts work out to (2045 / 1550 and 783 / 580), below the day's USD/CAD
-- close (the fxRate rows below: 1.340551 and 1.360710).
INSERT INTO portfolioActivity (activityID, portfolioAccountID, activityDate, activityType, securityID, activityQuantity, activityPrice, activityFee, activityNativeAmount, activityFillTime, activityAmount, activityConversionRate, activityBookingDate, activityMemo) VALUES
(1, 1, '2022-09-06', 'deposit',  NULL, NULL, NULL,   NULL, NULL,    NULL,                     6000.00, NULL,     NULL,         'Contribution'),
(2, 1, '2022-09-07', 'buy',      1,    150,  24.10,  NULL, NULL,    NULL,                    -3615.00, NULL,     NULL,         NULL),
(3, 1, '2022-09-08', 'buy',      2,    10,   155.00, NULL, 1550.00, '2022-09-08T10:31-04:00', -2045.00, 1.319355, NULL,        'Converted from CAD'),
(4, 2, '2022-10-03', 'deposit',  NULL, NULL, NULL,   NULL, NULL,    NULL,                     3000.00, NULL,     NULL,         'Contribution'),
(5, 2, '2022-10-04', 'buy',      1,    100,  23.50,  4.95, NULL,    NULL,                    -2354.95, NULL,     NULL,         NULL),
(6, 1, '2022-12-12', 'sell',     2,    4,    145.00, NULL, 580.00,  '2022-12-12T14:02-05:00',  783.00, 1.350000, '2022-12-21', 'Proceeds converted to CAD'),
(7, 1, '2022-12-15', 'dividend', 1,    NULL, NULL,   NULL, NULL,    NULL,                       21.75, NULL,     NULL,         NULL);

-- A close for every weekday from a week before the first activity to
-- TEST_NOW (day 0 is Mon Aug 29, day 113 Tue Dec 20), and the USD/CAD rate
-- (seq_0_to_113 is MariaDB's built-in Sequence engine)
INSERT INTO securityPrice (securityID, priceDate, priceClose)
SELECT 1, '2022-08-29' + INTERVAL seq DAY, ROUND(23.80 + 0.60 * SIN(seq / 7) + seq * 0.006, 4)
FROM seq_0_to_113 WHERE WEEKDAY('2022-08-29' + INTERVAL seq DAY) < 5;

INSERT INTO securityPrice (securityID, priceDate, priceClose)
SELECT 2, '2022-08-29' + INTERVAL seq DAY, ROUND(150 + 8 * SIN(seq / 10) - seq * 0.08, 4)
FROM seq_0_to_113 WHERE WEEKDAY('2022-08-29' + INTERVAL seq DAY) < 5;

INSERT INTO fxRate (rateCurrency, rateDate, rateToCad)
SELECT 'USD', '2022-08-29' + INTERVAL seq DAY, ROUND(1.32 + 0.03 * SIN(seq / 15) + seq * 0.0002, 6)
FROM seq_0_to_113 WHERE WEEKDAY('2022-08-29' + INTERVAL seq DAY) < 5;
