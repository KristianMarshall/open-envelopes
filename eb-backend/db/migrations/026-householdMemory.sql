-- Household memory: a note is either the household's (memoryShared = 1,
-- every member's assistant gets it) or its author's own. userID is now the
-- author; ON DELETE SET NULL keeps a removed user's household notes, and
-- removeUser deletes their personal notes first. MariaDB can't drop and
-- re-add a constraint of the same name in one statement, so the foreign key
-- goes, the column changes, then the key comes back.
ALTER TABLE assistantMemory DROP FOREIGN KEY assistantMemory_fk_user;

ALTER TABLE assistantMemory
    MODIFY userID MEDIUMINT NULL,
    ADD COLUMN memoryShared BOOLEAN NOT NULL DEFAULT 0 AFTER userID;

ALTER TABLE assistantMemory
    ADD CONSTRAINT assistantMemory_fk_user
        FOREIGN KEY(userID) REFERENCES user(userID) ON DELETE SET NULL;

-- Facts, decisions and goals are about the budget; preferences stay personal
UPDATE assistantMemory SET memoryShared = 1 WHERE memoryKind <> 'preference';
