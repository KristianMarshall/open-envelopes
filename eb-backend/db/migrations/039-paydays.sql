-- Paydays (docs/features/paydays.md). Only Available to Budget's row
-- (categoryID 1), whose budget is the pay and whose frequency says how often,
-- uses these. payDate is a payday the others are counted from (NULL: not
-- tracked). payBonus: a month's third bi-weekly (or fifth weekly) paycheque is
-- left out of the monthly income; budgets from before this count it in, as
-- they did. payDateAsked: "Is this your regular payday?" was answered "Not
-- now", so it isn't asked again.
ALTER TABLE category
    ADD COLUMN payDate DATE NULL,
    ADD COLUMN payBonus BOOLEAN NOT NULL DEFAULT 0,
    ADD COLUMN payDateAsked BOOLEAN NOT NULL DEFAULT 0;
