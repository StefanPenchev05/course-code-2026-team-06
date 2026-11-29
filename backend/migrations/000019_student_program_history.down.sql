BEGIN;

LOCK TABLE student_program_history IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM student_program_history) THEN
        RAISE EXCEPTION 'refusing to remove recorded student program changes';
    END IF;
END;
$$;
DROP TABLE student_program_history;

COMMIT;
