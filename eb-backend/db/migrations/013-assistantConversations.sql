-- The budget assistant's saved conversations, one row per user and
-- conversation. The ID is the one the browser's chat sends with each request
-- (at most 64 characters of A-Z, a-z, 0-9, _ and -), so there is no
-- auto-increment. The messages are the AI SDK's UI messages as JSON text.
CREATE TABLE assistantConversation
(
	userID					MEDIUMINT		NOT NULL,
		CONSTRAINT	assistantConversation_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE CASCADE,
	conversationID			VARCHAR(64)		NOT NULL,
	conversationTitle		VARCHAR(100)	NOT NULL,
	conversationCreated		DATETIME		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	conversationUpdated		DATETIME		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	conversationMessages	LONGTEXT		NOT NULL,
	PRIMARY KEY (userID, conversationID)
);
