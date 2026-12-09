-- Protect retained documents and immutable review history on rollback.
DO $$ BEGIN
 IF EXISTS (SELECT FROM tutor_application_transcripts) THEN
  RAISE EXCEPTION 'cannot roll back while transcript evidence exists';
 END IF;
END $$;
DROP TABLE tutor_application_transcripts;
DROP FUNCTION protect_tutor_transcript();
