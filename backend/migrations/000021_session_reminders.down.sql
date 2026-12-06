BEGIN;

-- Removing the index changes no data; reminder queries only become slower.
DROP INDEX tutoring_sessions_accepted_starts_at_idx;

COMMIT;
