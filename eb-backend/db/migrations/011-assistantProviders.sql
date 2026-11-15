-- The budget assistant's providers and models, chosen in Settings. A key is
-- stored encrypted (AES-256-GCM, see Assistant/secrets.js): the ciphertext, its
-- IV and auth tag are base64 text, and only the last four characters of the
-- key are kept readable. Prices are per million tokens, in dollars.
CREATE TABLE assistantProvider
(
	providerID			MEDIUMINT		NOT NULL	AUTO_INCREMENT	PRIMARY KEY,
	providerName		VARCHAR(100)	NOT NULL,
	providerKind		ENUM('anthropic', 'openai-compatible')	NOT NULL,
	providerBaseURL		VARCHAR(500),
	providerKeyCipher	TEXT,
	providerKeyIV		VARCHAR(32),
	providerKeyTag		VARCHAR(32),
	providerKeyLast4	VARCHAR(4)
);

CREATE TABLE assistantModel
(
	modelID				MEDIUMINT		NOT NULL	AUTO_INCREMENT	PRIMARY KEY,
	providerID			MEDIUMINT		NOT NULL,
		CONSTRAINT	assistantModel_fk_assistantProvider
		FOREIGN KEY(providerID)
		REFERENCES assistantProvider(providerID) ON DELETE CASCADE,
	modelName			VARCHAR(200)	NOT NULL,
	modelLabel			VARCHAR(100)	NOT NULL,
	modelPriceInput		DECIMAL(10, 4),
	modelPriceOutput	DECIMAL(10, 4),
	modelPriceCached	DECIMAL(10, 4)
);
