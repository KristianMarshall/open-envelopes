-- Usage analytics on the hosted households (docs/code/usage.md): how often each
-- user opened each page on a day of their own calendar. Empty on every other
-- install.
CREATE TABLE pageVisit
(
	visitDate		DATE			NOT NULL,
	userID			MEDIUMINT		NOT NULL,
		CONSTRAINT	pageVisit_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE CASCADE,
	page			VARCHAR(60)		NOT NULL,
	visits			INT UNSIGNED	NOT NULL	DEFAULT 1,
	lastVisitAt		DATETIME		NOT NULL,
	PRIMARY KEY (visitDate, userID, page)
);
