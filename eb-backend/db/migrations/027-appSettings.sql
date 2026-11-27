-- The install's own settings, one row, shared by everyone using the budget
-- (Settings.queries.js): whether the server checks once a day for a newer
-- version (Services/updateCheck.service.js), on by default
CREATE TABLE appSettings (
	appSettingsID	TINYINT		NOT NULL	DEFAULT 1	PRIMARY KEY,
	updateCheck		BOOLEAN		NOT NULL	DEFAULT 1,
	CONSTRAINT appSettings_one_row CHECK (appSettingsID = 1)
);

INSERT INTO appSettings () VALUES ();
