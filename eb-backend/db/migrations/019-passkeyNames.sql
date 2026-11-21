-- Your passkeys (Settings > Users): a name the user chooses, and whether the
-- passkey is synced (backed up by a password manager), refreshed at sign-in.
ALTER TABLE publicKeyCredential
	ADD COLUMN credentialName VARCHAR(64) NULL DEFAULT NULL,
	ADD COLUMN credentialBackedUp BOOLEAN NOT NULL DEFAULT 0;
