CREATE TABLE tutor_application_transcripts (
 application_id uuid PRIMARY KEY,
 uploaded_by_user_id uuid NOT NULL,
 FOREIGN KEY (application_id, uploaded_by_user_id) REFERENCES tutor_applications(id, student_id),
 uploaded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 processed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 file_size_bytes integer NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 5242880),
 pdf_content bytea,
 extraction_result text NOT NULL CHECK (extraction_result IN ('MATCH','MISMATCH','SUBJECT_NOT_FOUND','UNREADABLE')),
 extracted_grade numeric(4,2) CHECK (extracted_grade BETWEEN 0 AND 20),
 verification_note text CHECK (octet_length(verification_note) BETWEEN 1 AND 2000 AND btrim(verification_note) <> ''),
 verified_grade numeric(4,2) CHECK (verified_grade BETWEEN 15 AND 20),
 file_deleted_at timestamptz,
 CHECK ((extraction_result IN ('MATCH','MISMATCH')) = (extracted_grade IS NOT NULL)),
 CHECK ((pdf_content IS NULL) = (file_deleted_at IS NOT NULL)),
 CHECK (octet_length(pdf_content) = file_size_bytes),
 CHECK (processed_at >= uploaded_at AND file_deleted_at >= processed_at)
);

CREATE FUNCTION protect_tutor_transcript() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE decision application_status;
BEGIN
 IF TG_OP IN ('DELETE','TRUNCATE') THEN RAISE EXCEPTION 'transcript history is immutable' USING ERRCODE='23514'; END IF;
 IF OLD.file_deleted_at IS NOT NULL THEN
   RAISE EXCEPTION 'transcript history is immutable' USING ERRCODE='23514';
 END IF;
 SELECT status INTO decision FROM tutor_applications WHERE id=OLD.application_id;
 IF NEW.file_deleted_at IS NULL OR decision='PENDING'
    OR ROW(NEW.application_id,NEW.uploaded_by_user_id,NEW.uploaded_at,NEW.processed_at,NEW.file_size_bytes,NEW.extraction_result,NEW.extracted_grade)
       IS DISTINCT FROM ROW(OLD.application_id,OLD.uploaded_by_user_id,OLD.uploaded_at,OLD.processed_at,OLD.file_size_bytes,OLD.extraction_result,OLD.extracted_grade)
    OR (decision='APPROVED' AND (NEW.verified_grade IS NULL OR
        (OLD.extraction_result <> 'MATCH' AND NEW.verification_note IS NULL)))
    OR (decision='REJECTED' AND (NEW.verification_note IS NOT NULL OR NEW.verified_grade IS NOT NULL)) THEN
   RAISE EXCEPTION 'invalid transcript decision' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_tutor_transcript BEFORE UPDATE OR DELETE ON tutor_application_transcripts
 FOR EACH ROW EXECUTE FUNCTION protect_tutor_transcript();
CREATE TRIGGER protect_tutor_transcript_truncate BEFORE TRUNCATE ON tutor_application_transcripts FOR EACH STATEMENT EXECUTE FUNCTION protect_tutor_transcript();
