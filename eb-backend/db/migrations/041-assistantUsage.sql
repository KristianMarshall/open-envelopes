-- What the assistant used on the server settings' key, on the hosted households
-- (docs/code/usage.md): tokens and web searches per calendar month (UTC, its
-- first day) and model, for the whole household. Empty on every other install.
CREATE TABLE assistantUsage
(
	usageMonth		DATE			NOT NULL,
	model			VARCHAR(100)	NOT NULL,
	input			BIGINT UNSIGNED	NOT NULL,
	cachedInput		BIGINT UNSIGNED	NOT NULL,
	cacheWrite		BIGINT UNSIGNED	NOT NULL,
	output			BIGINT UNSIGNED	NOT NULL,
	searches		INT UNSIGNED	NOT NULL,
	PRIMARY KEY (usageMonth, model)
);
