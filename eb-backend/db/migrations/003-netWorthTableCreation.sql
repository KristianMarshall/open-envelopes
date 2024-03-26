CREATE TABLE netWorthCategory
(
	netWorthCatID		MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	netWorthCatName		VARCHAR(255)	NOT NULL,
	netWorthCatHidden	BOOLEAN 		NOT NULL 	DEFAULT 0,
	netWorthCatDeleted	BOOLEAN 		NOT NULL 	DEFAULT 0
);

CREATE TABLE netWorth
(
	netWorthID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	netWorthDate		DATE			NOT NULL,
	netWorthAmt			DECIMAL(8 ,2)	NOT NULL,
	netWorthMemo		VARCHAR(255),
	netWorthCatID 		MEDIUMINT		NOT NULL,
		CONSTRAINT	netWorth_fk_netWorthCategory
		FOREIGN KEY(netWorthCatID)				
		REFERENCES netWorthCategory(netWorthCatID)
);