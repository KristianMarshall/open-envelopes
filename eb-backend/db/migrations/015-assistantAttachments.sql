-- Images attached to the budget assistant's chat messages. An upload is kept
-- here (the bytes, at most 2 MB each) and a message refers to it by URL. It
-- belongs to no conversation (attachmentConversationID NULL) until a chat
-- request that names it is sent; unclaimed ones are deleted a day after the
-- user's next upload. Every query is scoped to a user.
CREATE TABLE assistantAttachment
(
	attachmentID			MEDIUMINT		NOT NULL	AUTO_INCREMENT		PRIMARY KEY,
	userID					MEDIUMINT		NOT NULL,
		CONSTRAINT	assistantAttachment_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE CASCADE,
	attachmentConversationID	VARCHAR(64)	NULL,
	attachmentMediaType		VARCHAR(20)		NOT NULL,
	attachmentName			VARCHAR(200)	NOT NULL,
	attachmentData			MEDIUMBLOB		NOT NULL,
	attachmentCreated		DATETIME		NOT NULL	DEFAULT CURRENT_TIMESTAMP
);

-- Whether a model can read images
ALTER TABLE assistantModel
	ADD COLUMN modelVision BOOLEAN NOT NULL DEFAULT 1;
