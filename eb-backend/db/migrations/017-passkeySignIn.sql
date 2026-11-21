-- Sign-in by the passkey alone: the credential is found by its ID, so the ID
-- is unique. The legacy passport-fido2-webauthn credentials (no
-- webAuthnPublicKey) and their publicKey column go; removing a user removes
-- their passkeys; credentialLastUsed is set at each sign-in.
DELETE FROM publicKeyCredential WHERE webAuthnPublicKey IS NULL;

ALTER TABLE publicKeyCredential DROP FOREIGN KEY publicKeyCredential_fk_user;

ALTER TABLE publicKeyCredential
	DROP COLUMN publicKey,
	MODIFY COLUMN webAuthnPublicKey BLOB NOT NULL,
	ADD COLUMN credentialLastUsed TIMESTAMP NULL DEFAULT NULL,
	ADD CONSTRAINT publicKeyCredential_externalID UNIQUE (externalID),
	ADD CONSTRAINT publicKeyCredential_fk_user
		FOREIGN KEY (userID) REFERENCES user(userID) ON DELETE CASCADE;
