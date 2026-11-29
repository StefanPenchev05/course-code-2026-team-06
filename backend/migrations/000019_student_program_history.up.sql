BEGIN;

CREATE TABLE student_program_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES students(user_id),
    from_program_id uuid NOT NULL REFERENCES programs(id),
    to_program_id uuid NOT NULL REFERENCES programs(id),
    record_reference text NOT NULL CHECK (record_reference ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$'),
    recorded_by name NOT NULL DEFAULT session_user,
    changed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    CHECK (from_program_id <> to_program_id),
    UNIQUE (student_id, record_reference)
);
CREATE TRIGGER student_program_history_immutable BEFORE UPDATE OR DELETE ON student_program_history
    FOR EACH ROW EXECUTE FUNCTION guard_audit_evidence();
CREATE TRIGGER student_program_history_no_truncate BEFORE TRUNCATE ON student_program_history
    FOR EACH STATEMENT EXECUTE FUNCTION guard_audit_evidence();

COMMIT;
