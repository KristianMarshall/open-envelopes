-- The app's limits people ran into on the hosted households (docs/code/usage.md,
-- "Limits"): which one and how often, per day. Never the file, or who it was.
-- Empty on every other install.
CREATE TABLE limitHit
(
	hitDate			DATE			NOT NULL,
	reached			VARCHAR(60)		NOT NULL,
	times			INT UNSIGNED	NOT NULL	DEFAULT 1,
	lastHitAt		DATETIME		NOT NULL,
	PRIMARY KEY (hitDate, reached)
);
