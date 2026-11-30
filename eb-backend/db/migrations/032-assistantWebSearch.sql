-- Web search for the budget assistant (docs/features/assistant-web-search.md):
-- whether the assistant may use the model provider's web search, for the
-- whole household (Settings > Assistant). On by default.
ALTER TABLE appSettings
    ADD COLUMN assistantWebSearch BOOLEAN NOT NULL DEFAULT 1;
