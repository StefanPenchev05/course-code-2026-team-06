BEGIN;

-- Rolling back would drop each report's semester and could not store hidden
-- figures, so it refuses while reports exist. It is not a retention mechanism.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM sponsor_reports) THEN
        RAISE EXCEPTION 'sponsor reports exist; migration 22 cannot be rolled back without losing them';
    END IF;
END;
$$;

DROP TRIGGER sponsor_reports_no_truncate ON sponsor_reports;
DROP TRIGGER sponsor_reports_immutable ON sponsor_reports;
DROP FUNCTION guard_sponsor_report();

ALTER TABLE sponsor_reports
    DROP CONSTRAINT sponsor_reports_one_per_sponsor,
    DROP CONSTRAINT sponsor_reports_minimum_group,
    DROP COLUMN semester_id,
    ALTER COLUMN active_users SET NOT NULL,
    ALTER COLUMN sessions_held SET NOT NULL;

ALTER TABLE sponsors DROP COLUMN is_active;

COMMIT;
