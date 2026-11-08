-- "Extra" transfers (moves that don't count towards the monthly budget, so
-- Got Paid ignores them) were recognised by a memo of "Extra". They get their
-- own flag; memos stay as they are. Every transfer whose memo starts with
-- "Extra" is flagged, which also catches memos like "Extra - Hair Cut".
ALTER TABLE categoryTransfer
    ADD COLUMN catTranExtra BOOLEAN NOT NULL DEFAULT 0;

UPDATE categoryTransfer SET catTranExtra = 1 WHERE catTranMemo LIKE 'Extra%';
