-- No schema change. getDashboardTable (createProcs.sql) now returns each
-- envelope's budget and its frequency; procedures are only recreated when a
-- migration runs, so this migration makes existing databases pick it up.
DO 0;
