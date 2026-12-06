BEGIN;

-- D16: the worker looks for accepted sessions starting within the next 24 hours
-- in every cycle. This partial index keeps that scan small. Reminders use the
-- existing SESSION_REMINDER notification type and outbox; no data is changed.
CREATE INDEX tutoring_sessions_accepted_starts_at_idx ON tutoring_sessions (starts_at) WHERE status = 'ACCEPTED';

COMMIT;
