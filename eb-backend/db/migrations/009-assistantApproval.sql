-- Whether the budget assistant asks before it changes anything: 'ask' (the
-- default) or 'allow' (it makes changes without asking).
ALTER TABLE user
    ADD COLUMN userAssistantApproval VARCHAR(5) NOT NULL DEFAULT 'ask';
