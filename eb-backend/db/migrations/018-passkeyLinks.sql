-- One-time links made in Settings > Users: an invite (a new user, named by
-- the inviter, makes a passkey) or a reset (an existing user makes a new
-- passkey; the old ones are removed). Only the SHA-256 of the link's token is
-- kept. A link is used once (linkUsed) and works until linkExpires; removing
-- a user removes the links they made and the reset links for them.
CREATE TABLE passkeyLink
(
	linkID			MEDIUMINT		NOT NULL	AUTO_INCREMENT	PRIMARY KEY,
	linkTokenHash	CHAR(64)		NOT NULL	UNIQUE,
	linkKind		VARCHAR(6)		NOT NULL,
	linkEmail		VARCHAR(255),
	linkUserID		MEDIUMINT,
		CONSTRAINT	passkeyLink_fk_user
		FOREIGN KEY(linkUserID)
		REFERENCES user(userID) ON DELETE CASCADE,
	linkCreatedBy	MEDIUMINT		NOT NULL,
		CONSTRAINT	passkeyLink_fk_createdBy
		FOREIGN KEY(linkCreatedBy)
		REFERENCES user(userID) ON DELETE CASCADE,
	linkCreated		TIMESTAMP		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	linkExpires		TIMESTAMP		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	linkUsed		TIMESTAMP		NULL		DEFAULT NULL
);
