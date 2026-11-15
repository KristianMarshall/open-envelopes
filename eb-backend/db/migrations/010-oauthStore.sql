-- Storage for oidc-provider (the MCP server's OAuth sessions, grants, tokens
-- and registered clients), plus its ES256 signing key (model 'SigningKey').
-- One row per model and ID; the tokens carry a grantId so a grant can be
-- revoked with everything issued under it. Times are Unix seconds.
CREATE TABLE oauthStore
(
	model			VARCHAR(64)		NOT NULL,
	id				VARCHAR(255)	NOT NULL,
	payload			LONGTEXT		NOT NULL,
	grantId			VARCHAR(255),
	uid				VARCHAR(255),
	expiresAt		BIGINT,
	consumedAt		BIGINT,
	PRIMARY KEY (model, id),
	INDEX oauthStore_grantId (grantId),
	INDEX oauthStore_uid (uid),
	INDEX oauthStore_expiresAt (expiresAt)
);
