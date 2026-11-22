CREATE TABLE portfolioAccount (
    portfolioAccountID MEDIUMINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    portfolioAccountName VARCHAR(255) NOT NULL UNIQUE,
    netWorthCatID MEDIUMINT NULL UNIQUE,
    portfolioAccountHidden BOOLEAN NOT NULL DEFAULT 0,
    portfolioAccountDeleted BOOLEAN NOT NULL DEFAULT 0,
    FOREIGN KEY (netWorthCatID) REFERENCES netWorthCategory(netWorthCatID)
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
    activityType ENUM('buy', 'sell', 'deposit', 'withdrawal', 'dividend') NOT NULL,
    securityID MEDIUMINT NULL,
    activityQuantity DECIMAL(18,6) NULL,
    activityPrice DECIMAL(14,4) NULL,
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
