-- What broke on the hosted households (docs/code/usage.md, "Errors"): the page
-- or request, the error's type, where in the code and the app's version, per
-- day. Never the error's own text, or who had it. Empty on every other install.
CREATE TABLE appError
(
	errorDate		DATE			NOT NULL,
	kind			VARCHAR(10)		NOT NULL,
	page			VARCHAR(60)		NOT NULL,
	type			VARCHAR(60)		NOT NULL,
	place			VARCHAR(300)	NOT NULL,
	version			VARCHAR(20)		NOT NULL,
	times			INT UNSIGNED	NOT NULL	DEFAULT 1,
	lastErrorAt		DATETIME		NOT NULL,
	PRIMARY KEY (errorDate, kind, page, type, place, version)
);
