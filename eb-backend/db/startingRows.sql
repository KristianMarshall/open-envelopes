-- The rows a new budget starts with. setupDatabase.sql's tables get them on a
-- fresh install, and db/emptyBudget.js puts them back after the last person
-- deleted their account. The IDs are written out: the app's code relies on
-- them, and a table's next automatic ID doesn't start over when it is emptied.

INSERT INTO appSettings () VALUES ();

INSERT INTO catGroup (catGroupID, catGroupName) VALUES
(1, 'Built-in'),
(2, 'No Group');

INSERT INTO timeOptions (timeOpID, timeOpName, timeOpLength) VALUES
(1, 'Yearly',		1),
(2, 'Monthly',		12),
(3, 'Bi-Weekly',	26),
(4, 'Weekly',		52),
(5, 'Daily',		365),
(6, 'Semi-Monthly',	24);

INSERT INTO category (categoryID, categoryName, categoryBudget, timeOpID, categoryDate, catGroupID) VALUES
(1, 'Available to Budget',	0,		2,		NULL,	1),
(2, 'Account Transfer',		NULL,	NULL,	NULL,	1);

-- A new budget plans on the paycheques every month has; a third bi-weekly (or
-- fifth weekly) one is a bonus, so it can't leave anyone short
UPDATE category SET payBonus = 1 WHERE categoryID = 1;
