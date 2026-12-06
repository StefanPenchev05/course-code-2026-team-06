BEGIN;

-- D17/D18: a sponsor report becomes an immutable, anonymous snapshot of one
-- faculty's activity in one whole past semester, and a sponsor can be taken
-- off the public acknowledgement without deleting it. No application code has
-- written sponsor_reports before this migration, so rows are not expected;
-- stop instead of guessing the semester of an existing row.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM sponsor_reports) THEN
        RAISE EXCEPTION 'sponsor_reports already has rows; keep a copy and remove them before migration 22';
    END IF;
END;
$$;

-- Only active sponsors are acknowledged in the app (FR22). Older reports keep
-- their sponsor when a sponsorship ends.
ALTER TABLE sponsors ADD COLUMN is_active boolean NOT NULL DEFAULT true;

-- Figures are either all hidden, because fewer than five people took part,
-- or shown with at least five active users. The average rating may still be
-- hidden on its own when fewer than five ratings exist. One report per
-- sponsor, faculty and semester; the leading columns also find the first
-- (frozen) report of a faculty and semester.
ALTER TABLE sponsor_reports
    ADD COLUMN semester_id uuid NOT NULL REFERENCES semesters (id),
    ALTER COLUMN active_users DROP NOT NULL,
    ALTER COLUMN sessions_held DROP NOT NULL,
    ADD CONSTRAINT sponsor_reports_minimum_group CHECK (
        (active_users IS NULL AND sessions_held IS NULL AND average_feedback IS NULL)
        OR (active_users >= 5 AND sessions_held IS NOT NULL)
    ),
    ADD CONSTRAINT sponsor_reports_one_per_sponsor UNIQUE (faculty_id, semester_id, sponsor_id);

-- A report is a snapshot that was handed to a sponsor: it is never edited or
-- deleted by the application. Retention needs a separate, approved procedure.
CREATE FUNCTION guard_sponsor_report() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE check_violation USING MESSAGE='sponsor reports are immutable snapshots';
END;
$$;

CREATE TRIGGER sponsor_reports_immutable BEFORE UPDATE OR DELETE ON sponsor_reports
    FOR EACH ROW EXECUTE FUNCTION guard_sponsor_report();
CREATE TRIGGER sponsor_reports_no_truncate BEFORE TRUNCATE ON sponsor_reports
    FOR EACH STATEMENT EXECUTE FUNCTION guard_sponsor_report();

COMMIT;
