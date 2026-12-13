BEGIN;

-- D21: the worker completes an accepted session once its scheduled end has
-- passed, unless a no-show report about it is pending or a problem report about
-- it is open. It records that completion with actor SYSTEM and no completing
-- tutor, so completed_by_tutor_id may now stay empty. A completion by the tutor
-- (D06) still records the tutor, and only the session's own tutor.
ALTER TABLE tutoring_sessions
    DROP CONSTRAINT tutoring_sessions_check14,
    ADD CONSTRAINT tutoring_sessions_completion_check CHECK (
        completed_at IS NULL
        OR (completed_at >= ends_at AND (completed_by_tutor_id IS NULL OR completed_by_tutor_id = tutor_id))
    );

-- The worker looks for ended accepted sessions in every cycle. This partial
-- index keeps that scan small, like the reminder index of migration 21.
CREATE INDEX tutoring_sessions_accepted_ends_at_idx ON tutoring_sessions (ends_at) WHERE status = 'ACCEPTED';

COMMIT;
