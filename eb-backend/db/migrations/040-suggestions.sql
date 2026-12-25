-- Suggested transactions (docs/features/suggested-transactions.md). The browser
-- works them out; stored are how far ahead to look (0 is off) and what the
-- household said no to: one date, or never (NULL). suggestionKey is the
-- browser's name for what repeats (Pages/Transactions/suggestions.js),
-- suggestionName what Settings calls it.
ALTER TABLE appSettings
    ADD COLUMN suggestDaysAhead TINYINT UNSIGNED NOT NULL DEFAULT 14;

CREATE TABLE suggestionRefusal
(
	suggestionRefusalID	MEDIUMINT		NOT NULL	AUTO_INCREMENT	PRIMARY KEY,
	suggestionKey		VARCHAR(300)	NOT NULL,
	suggestionDate		DATE			NULL,
	suggestionName		VARCHAR(255)	NOT NULL
);
