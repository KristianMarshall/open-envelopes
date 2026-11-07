-- No schema change. The AccountBalance view (createViews.sql) now keeps
-- accounts whose transactions are all pending; views are only recreated when
-- a migration runs, so this migration makes existing databases pick it up.
DO 0;
