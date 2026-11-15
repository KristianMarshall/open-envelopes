-- The budget assistant's memory: short notes it keeps about how the user
-- budgets (preference, decision, goal or fact), a switch per user to turn
-- memory off, and a summary per saved conversation (made after a reply, so
-- search_memory can find what earlier chats covered). conversationSummaryCount
-- is how many messages the conversation had when the summary was made.
ALTER TABLE user
    ADD COLUMN userAssistantMemory BOOLEAN NOT NULL DEFAULT 1;

CREATE TABLE assistantMemory
(
    memoryID                MEDIUMINT       NOT NULL    AUTO_INCREMENT      PRIMARY KEY,
    userID                  MEDIUMINT       NOT NULL,
        CONSTRAINT  assistantMemory_fk_user
        FOREIGN KEY(userID)
        REFERENCES user(userID) ON DELETE CASCADE,
    memoryKind              VARCHAR(10)     NOT NULL,
    memoryText              VARCHAR(500)    NOT NULL,
    memoryCreated           DATETIME        NOT NULL    DEFAULT CURRENT_TIMESTAMP,
    memoryUpdated           DATETIME        NOT NULL    DEFAULT CURRENT_TIMESTAMP,
    memoryConversationID    VARCHAR(64)     NULL
);

ALTER TABLE assistantConversation
    ADD COLUMN conversationSummary TEXT NULL,
    ADD COLUMN conversationSummaryCount SMALLINT NOT NULL DEFAULT 0;
