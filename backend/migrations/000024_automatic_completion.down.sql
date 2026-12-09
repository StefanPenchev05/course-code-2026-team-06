BEGIN;

-- The earlier check requires a completing tutor. Sessions the worker completed
-- keep their completion and get their own tutor as completing tutor; their
-- session history still records that the system completed them.
DROP INDEX tutoring_sessions_accepted_ends_at_idx;
UPDATE tutoring_sessions SET completed_by_tutor_id = tutor_id
WHERE completed_at IS NOT NULL AND completed_by_tutor_id IS NULL;
ALTER TABLE tutoring_sessions
    DROP CONSTRAINT tutoring_sessions_completion_check,
    ADD CONSTRAINT tutoring_sessions_check14 CHECK (
        completed_at IS NULL
        OR (completed_at >= ends_at AND completed_by_tutor_id IS NOT DISTINCT FROM tutor_id)
    );

COMMIT;
