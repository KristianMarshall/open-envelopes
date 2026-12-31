CREATE TABLE catGroup
(
	catGroupID			MEDIUMINT 	NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	catGroupName		VARCHAR(255) NOT NULL
);

CREATE TABLE timeOptions
(
	timeOpID		MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	timeOpName		VARCHAR(20) 	NOT NULL,
	timeOpLength	MEDIUMINT		NOT NULL
);

CREATE TABLE category
(
	categoryID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	categoryName		VARCHAR(255) 	NOT NULL,
	categoryHidden		BOOLEAN 		NOT NULL 	DEFAULT 0,
	categoryDeleted		BOOLEAN 		NOT NULL 	DEFAULT 0,
	categoryBudget		DECIMAL(8 ,2)	DEFAULT 0,
	categoryBudgetFormula	VARCHAR(500)	NULL		DEFAULT NULL,
	timeOpID			MEDIUMINT,
		CONSTRAINT	category_fk_timeOptions
		FOREIGN KEY(timeOpID)				
        REFERENCES timeOptions(timeOpID),
	categoryDate		DATE,
    catGroupID 			MEDIUMINT,
		CONSTRAINT	category_fk_catGroups
		FOREIGN KEY(catGroupID)				
        REFERENCES catGroup(catGroupID),
	-- The pay's own columns, used on Available to Budget's row only (migration 039)
	payDate				DATE			NULL,
	payBonus			BOOLEAN			NOT NULL	DEFAULT 0,
	payDateAsked		BOOLEAN			NOT NULL	DEFAULT 0
);

CREATE TABLE account
(
	accountID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	accountName			VARCHAR(255)	NOT NULL 	UNIQUE,
	accountHidden		BOOLEAN 		NOT NULL 	DEFAULT 0,
	accountInNetWorth	BOOLEAN 		NOT NULL 	DEFAULT 1,
	startTransactionID 	MEDIUMINT,
	endTransactionID 	MEDIUMINT, -- constraint added after transaction table
	accountBalanceDate	DATE			NULL -- the day the balance was entered (migration 038)
);

CREATE TABLE vendor
(
	vendorID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	vendorName			VARCHAR(255)	NOT NULL	UNIQUE,
	vendorDeleted		BOOLEAN 		NOT NULL 	DEFAULT 0
);

CREATE TABLE user
(
	userID			    MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	userFirstName		VARCHAR(255),
	userLastName		VARCHAR(255),
	userEmail		    VARCHAR(255)	NOT NULL    UNIQUE,
	userAssistantApproval	VARCHAR(5)	NOT NULL	DEFAULT 'ask',
	userAssistantMemory		BOOLEAN		NOT NULL	DEFAULT 1,
	-- Colours (migration 029; null is the default)
	userThemeAccent		VARCHAR(7)	NULL,
	userThemePanels		VARCHAR(7)	NULL,
	userThemeTopBar		VARCHAR(6)	NULL,
	-- The getting-started checklist opened by itself once, and hidden (migration 031)
	userGettingStartedOpened	BOOLEAN	NOT NULL	DEFAULT 0,
	userGettingStartedHidden	BOOLEAN	NOT NULL	DEFAULT 0,
	-- The user has answered the getting-started welcome (migration 037)
	userWelcomed	BOOLEAN	NOT NULL	DEFAULT 0,
	createdAt		    TIMESTAMP		NOT NULL	DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE publicKeyCredential
(
	publicKeyCredentialID		MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	userID						MEDIUMINT		NOT NULL,
		CONSTRAINT	publicKeyCredential_fk_user
		FOREIGN KEY(userID)				
		REFERENCES user(userID) ON DELETE CASCADE,
	externalID					VARCHAR(255)	NOT NULL,
		CONSTRAINT	publicKeyCredential_externalID	UNIQUE (externalID),
	userHandle 			BLOB,
	webAuthnPublicKey			BLOB			NOT NULL,
	signatureCounter			INT UNSIGNED	NOT NULL	DEFAULT 0,
	transports					JSON,
	createdAt					TIMESTAMP		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	credentialLastUsed			TIMESTAMP		NULL		DEFAULT NULL,
	credentialName				VARCHAR(64)		NULL		DEFAULT NULL,
	credentialBackedUp			BOOLEAN			NOT NULL	DEFAULT 0
);

-- One-time invite and reset links (Settings > Users); only the SHA-256 of
-- the token is kept. See migration 018.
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

CREATE TABLE transaction
(
	transactionID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	transactionDate			DATE			NOT NULL,
	transactionAmt			DECIMAL(8 ,2)	NOT NULL,
    categoryID 				MEDIUMINT		NOT NULL,
		CONSTRAINT	transaction_fk_category
		FOREIGN KEY(categoryID)				
        REFERENCES category(categoryID),
	accountID 				MEDIUMINT		NOT NULL,
		CONSTRAINT	transaction_fk_accounts
		FOREIGN KEY(accountID)				
        REFERENCES account(accountID),
	vendorID 				MEDIUMINT,
		CONSTRAINT	transaction_fk_vendor
		FOREIGN KEY(vendorID)				
        REFERENCES vendor(vendorID),
	transactionMemo			VARCHAR(255),
    transactionPending		BOOLEAN		NOT NULL	DEFAULT 0
);

ALTER TABLE account
    ADD CONSTRAINT accountStart_fk_transaction
    FOREIGN KEY(startTransactionID)                
    REFERENCES transaction(transactionID),
    ADD CONSTRAINT accountEnd_fk_transaction
    FOREIGN KEY(endTransactionID)                
    REFERENCES transaction(transactionID);

-- What a bank's CSV file looked like and how it was read (migration 038)
CREATE TABLE importFile
(
	accountID			MEDIUMINT		NOT NULL,
		CONSTRAINT	importFile_fk_account
		FOREIGN KEY(accountID)
		REFERENCES account(accountID) ON DELETE CASCADE,
	importFileShape		VARCHAR(500)	NOT NULL,
	importFileChoices	VARCHAR(2000)	NOT NULL,
	PRIMARY KEY (accountID, importFileShape)
);

CREATE TABLE categoryTransfer
(
	catTranID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	catTranDate			DATE			NOT NULL,
	catTranAmt			DECIMAL(8 ,2)	NOT NULL,
	fromCategoryID 		MEDIUMINT		NOT NULL,
		CONSTRAINT	categoryTransfer_fk_category_from
		FOREIGN KEY(fromCategoryID)				
        REFERENCES category(categoryID),
	toCategoryID 		MEDIUMINT		NOT NULL,
		CONSTRAINT	categoryTransfer_fk_category_to
		FOREIGN KEY(toCategoryID)				
        REFERENCES category(categoryID),
	catTranMemo			VARCHAR(255),
	catTranAutoTran		TINYINT,
	catTranExtra		BOOLEAN			NOT NULL	DEFAULT 0
);

CREATE TABLE netWorthCategory
(
	netWorthCatID		MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	netWorthCatName		VARCHAR(255)	NOT NULL,
	netWorthCatType		ENUM('asset', 'liability')	NOT NULL	DEFAULT 'asset',
	netWorthCatHidden	BOOLEAN 		NOT NULL 	DEFAULT 0,
	netWorthCatDeleted	BOOLEAN 		NOT NULL 	DEFAULT 0
);

CREATE TABLE netWorth
(
	netWorthID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	netWorthDate		DATE			NOT NULL,
	netWorthAmt			DECIMAL(12, 2)	NOT NULL, -- signed: 0 or more for an asset, 0 or less for a liability
	netWorthMemo		VARCHAR(255),
	netWorthCatID 		MEDIUMINT		NOT NULL,
		CONSTRAINT	netWorth_fk_netWorthCategory
		FOREIGN KEY(netWorthCatID)				
		REFERENCES netWorthCategory(netWorthCatID)
);

-- Loans (docs/code/loans.md): a Net Worth liability whose balance is worked out
-- from its latest entry, one payment at a time. loanPayday is any one payment
-- date; the others follow from it and loanFrequency (payments a year).
CREATE TABLE loan
(
	netWorthCatID		MEDIUMINT 		NOT NULL	PRIMARY KEY,
		CONSTRAINT	loan_fk_netWorthCategory
		FOREIGN KEY(netWorthCatID)
		REFERENCES netWorthCategory(netWorthCatID),
	loanKind			ENUM('fixedMortgage', 'variableMortgage', 'other')	NOT NULL,
	loanRate			DECIMAL(6, 3)	NOT NULL, -- percent a year
	loanPayment			DECIMAL(12, 2)	NOT NULL,
	loanFrequency		SMALLINT		NOT NULL, -- 12, 24, 26 or 52
	loanPayday			DATE			NOT NULL
);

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

-- The install's own settings, one row (migrations 027, 028, 030, 035, 036 and 046)
CREATE TABLE appSettings (
	appSettingsID	TINYINT		NOT NULL	DEFAULT 1	PRIMARY KEY,
	updateCheck		BOOLEAN		NOT NULL	DEFAULT 1,
	autoUpdate		BOOLEAN		NULL,
	timeZone		VARCHAR(64)	NULL,
	setupSkipped	VARCHAR(200)	NULL,
	appInstalledAt	DATETIME	NULL,
	inviteTouredAt	DATETIME	NULL,
	assistantWebSearch	BOOLEAN	NOT NULL	DEFAULT 1,
	backupKeySalt	VARBINARY(16)	NULL,
	backupKey		VARBINARY(32)	NULL,
	backupKeySetAt	DATETIME	NULL,
	installID		CHAR(36)	NOT NULL	DEFAULT (UUID()),
	budgetDeletedAt	DATETIME	NULL,
	spentSetupCode	CHAR(64)	NULL,
	suggestDaysAhead	TINYINT UNSIGNED	NOT NULL	DEFAULT 14,
	CONSTRAINT appSettings_one_row CHECK (appSettingsID = 1)
);

-- What the household said no to among the suggested transactions (migration 046)
CREATE TABLE suggestionRefusal
(
	suggestionRefusalID	MEDIUMINT		NOT NULL	AUTO_INCREMENT	PRIMARY KEY,
	suggestionKey		VARCHAR(300)	NOT NULL,
	suggestionDate		DATE			NULL,
	suggestionName		VARCHAR(255)	NOT NULL
);

CREATE TABLE backupDevice
(
	deviceID		CHAR(36)		NOT NULL	PRIMARY KEY,
	userID			MEDIUMINT		NOT NULL,
		CONSTRAINT	backupDevice_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE CASCADE,
	deviceLabel		VARCHAR(100)	NOT NULL,
	deviceFiles		VARCHAR(1000)	NOT NULL,
	deviceSeenAt	DATETIME		NOT NULL
);

CREATE TABLE pageVisit
(
	visitDate		DATE			NOT NULL,
	userID			MEDIUMINT		NOT NULL,
		CONSTRAINT	pageVisit_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE CASCADE,
	page			VARCHAR(60)		NOT NULL,
	visits			INT UNSIGNED	NOT NULL	DEFAULT 1,
	lastVisitAt		DATETIME		NOT NULL,
	PRIMARY KEY (visitDate, userID, page)
);

CREATE TABLE assistantUsage
(
	usageMonth		DATE			NOT NULL,
	model			VARCHAR(100)	NOT NULL,
	input			BIGINT UNSIGNED	NOT NULL,
	cachedInput		BIGINT UNSIGNED	NOT NULL,
	cacheWrite		BIGINT UNSIGNED	NOT NULL,
	output			BIGINT UNSIGNED	NOT NULL,
	searches		INT UNSIGNED	NOT NULL,
	PRIMARY KEY (usageMonth, model)
);

CREATE TABLE appError
(
	errorDate		DATE			NOT NULL,
	kind			VARCHAR(10)		NOT NULL,
	page			VARCHAR(60)		NOT NULL,
	type			VARCHAR(60)		NOT NULL,
	place			VARCHAR(300)	NOT NULL,
	version			VARCHAR(20)		NOT NULL,
	times			INT UNSIGNED	NOT NULL	DEFAULT 1,
	lastErrorAt		DATETIME		NOT NULL,
	PRIMARY KEY (errorDate, kind, page, type, place, version)
);

CREATE TABLE limitHit
(
	hitDate			DATE			NOT NULL,
	reached			VARCHAR(60)		NOT NULL,
	times			INT UNSIGNED	NOT NULL	DEFAULT 1,
	lastHitAt		DATETIME		NOT NULL,
	PRIMARY KEY (hitDate, reached)
);

CREATE TABLE migrations
(
	migrationID			MEDIUMINT 		NOT NULL 	AUTO_INCREMENT		PRIMARY KEY,
	migrationName		VARCHAR(255)	NOT NULL,
	migrationDate		TIMESTAMP 		NOT NULL	DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE schemaVersion (
  version 		INT 		NOT NULL	PRIMARY KEY,
  versionDate 	TIMESTAMP 	NOT NULL	DEFAULT CURRENT_TIMESTAMP
);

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
	modelPriceCached	DECIMAL(10, 4),
	modelReasoningEffort	VARCHAR(20),
	modelVision			BOOLEAN			NOT NULL	DEFAULT 1
);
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
	conversationSummary		TEXT			NULL,
	conversationSummaryCount	SMALLINT	NOT NULL	DEFAULT 0,
	PRIMARY KEY (userID, conversationID)
);

-- The assistant's memory notes (migrations 014 and 026): what it remembers
-- about the budget (memoryShared, every member's assistant gets it) or about
-- how one user wants help (their own). userID is the author; a removed
-- user's household notes stay, with NULL.
CREATE TABLE assistantMemory
(
	memoryID				MEDIUMINT		NOT NULL	AUTO_INCREMENT		PRIMARY KEY,
	userID					MEDIUMINT		NULL,
		CONSTRAINT	assistantMemory_fk_user
		FOREIGN KEY(userID)
		REFERENCES user(userID) ON DELETE SET NULL,
	memoryShared			BOOLEAN			NOT NULL	DEFAULT 0,
	memoryKind				VARCHAR(10)		NOT NULL,
	memoryText				VARCHAR(500)	NOT NULL,
	memoryCreated			DATETIME		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	memoryUpdated			DATETIME		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	memoryConversationID	VARCHAR(64)		NULL
);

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


CREATE TABLE portfolioAccount (
    portfolioAccountID MEDIUMINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolioAccountName VARCHAR(255) NOT NULL UNIQUE,
    netWorthCatID MEDIUMINT NULL UNIQUE,
    fundingCategoryID MEDIUMINT NULL,
    portfolioAccountHidden BOOLEAN NOT NULL DEFAULT 0,
    portfolioAccountDeleted BOOLEAN NOT NULL DEFAULT 0,
    UNIQUE KEY portfolioAccount_funding (fundingCategoryID),
    FOREIGN KEY (netWorthCatID) REFERENCES netWorthCategory(netWorthCatID),
    FOREIGN KEY (fundingCategoryID) REFERENCES category(categoryID)
);

CREATE TABLE security (
    securityID MEDIUMINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    securitySymbol VARCHAR(20) NOT NULL UNIQUE,
    securityName VARCHAR(255) NOT NULL,
    securityCurrency ENUM('CAD', 'USD') NOT NULL,
    securityType VARCHAR(32) NULL,
    securityPricesFetched DATETIME NULL
);

CREATE TABLE securityPrice (
    securityID MEDIUMINT NOT NULL,
    priceDate DATE NOT NULL,
    priceClose DECIMAL(14,4) NOT NULL,
    priceManual BOOLEAN NOT NULL DEFAULT 0,
    PRIMARY KEY (securityID, priceDate),
    FOREIGN KEY (securityID) REFERENCES security(securityID)
);

CREATE TABLE securitySplit (
    securityID MEDIUMINT NOT NULL,
    splitDate DATE NOT NULL,
    splitNew SMALLINT UNSIGNED NOT NULL,
    splitOld SMALLINT UNSIGNED NOT NULL,
    PRIMARY KEY (securityID, splitDate),
    FOREIGN KEY (securityID) REFERENCES security(securityID)
);

CREATE TABLE fxRate (
    rateCurrency ENUM('USD') NOT NULL,
    rateDate DATE NOT NULL,
    rateToCad DECIMAL(12,6) NOT NULL,
    PRIMARY KEY (rateCurrency, rateDate)
);

CREATE TABLE portfolioActivity (
    activityID INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolioAccountID MEDIUMINT NOT NULL,
    activityDate DATE NOT NULL,
    activityType ENUM('buy', 'sell', 'deposit', 'withdrawal', 'dividend', 'split') NOT NULL,
    securityID MEDIUMINT NULL,
    activityQuantity DECIMAL(18,6) NULL,
    activityPrice DECIMAL(14,4) NULL,
    activitySplitNew SMALLINT UNSIGNED NULL,
    activitySplitOld SMALLINT UNSIGNED NULL,
    activityFee DECIMAL(10,2) NULL,
    activityNativeAmount DECIMAL(14,4) NULL,
    activityFillTime VARCHAR(40) NULL,
    activityAmount DECIMAL(12,2) NULL,
    activityBookingDate DATE NULL,
    activityConversionRate DECIMAL(12,6) NULL,
    activityConversionMemo VARCHAR(255) NULL,
    activityMemo VARCHAR(255) NULL,
    INDEX (portfolioAccountID, activityDate, activityID),
    FOREIGN KEY (portfolioAccountID) REFERENCES portfolioAccount(portfolioAccountID),
    FOREIGN KEY (securityID) REFERENCES security(securityID)
);

ALTER TABLE netWorth
    ADD COLUMN portfolioAccountID MEDIUMINT NULL,
    ADD UNIQUE KEY netWorth_portfolio_month (portfolioAccountID, netWorthDate),
    ADD FOREIGN KEY (portfolioAccountID) REFERENCES portfolioAccount(portfolioAccountID);
