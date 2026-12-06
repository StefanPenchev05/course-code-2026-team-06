BEGIN;

-- D14: a session can be cancelled only up to its scheduled start, whoever
-- cancels it (participant, coordinator policy or suspension). The start
-- instant itself is still allowed, matching suspension's starts_at >= at.
-- Only new transitions to CANCELLED are checked, so existing history is kept
-- as recorded and never rewritten.
CREATE FUNCTION guard_session_cancellation_window() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status = 'CANCELLED' AND OLD.status <> 'CANCELLED'
       AND NEW.cancelled_at > NEW.starts_at THEN
        RAISE check_violation USING MESSAGE = 'a session can be cancelled only until its scheduled start';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tutoring_sessions_cancellation_window
BEFORE UPDATE OF status ON tutoring_sessions
FOR EACH ROW EXECUTE FUNCTION guard_session_cancellation_window();

COMMIT;
