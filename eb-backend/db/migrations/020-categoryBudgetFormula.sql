-- An envelope's budget can be a formula (Budget Config: `=12.99*1.13`). The
-- browser works it out and saves the result in categoryBudget, which is what
-- Got Paid, the Dashboard and the Monthly column read; the server only stores
-- the formula text so the cell can show it again. NULL means a plain number.
ALTER TABLE category ADD COLUMN categoryBudgetFormula VARCHAR(500) NULL DEFAULT NULL AFTER categoryBudget;
