BEGIN;

-- Removing the guard changes no stored data; the application rule still applies.
DROP TRIGGER tutoring_sessions_cancellation_window ON tutoring_sessions;
DROP FUNCTION guard_session_cancellation_window();

COMMIT;
