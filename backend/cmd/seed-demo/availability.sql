-- Preserve completed semesters and extend the dedicated calendar when needed.
INSERT INTO semesters (name,starts_at,ends_at)
SELECT 'Tutti local demo term',greatest(date_trunc('day',now()), max(ends_at)),
       date_trunc('day',now()) + interval '30 days'
FROM semesters
HAVING coalesce(max(ends_at), '-infinity') < now() + interval '8 days';

-- Fill only free whole-day windows, in Luxembourg time, covered by a semester.
WITH windows AS (
    SELECT ((now() AT TIME ZONE 'Europe/Luxembourg')::date+n+time '09:00') AT TIME ZONE 'Europe/Luxembourg' AS starts_at,
           ((now() AT TIME ZONE 'Europe/Luxembourg')::date+n+time '17:00') AT TIME ZONE 'Europe/Luxembourg' AS ends_at
    FROM generate_series(1,7) AS n
)
INSERT INTO availability_slots (tutor_id,starts_at,ends_at,allowed_mode)
SELECT 'f6000000-0000-4000-8000-000000000012',w.starts_at,w.ends_at,'BOTH'
FROM windows w
WHERE EXISTS (SELECT 1 FROM semesters s WHERE s.starts_at<=w.starts_at AND s.ends_at>=w.ends_at)
  AND NOT EXISTS (SELECT 1 FROM availability_slots a
      WHERE a.tutor_id='f6000000-0000-4000-8000-000000000012'
        AND a.starts_at<w.ends_at AND a.ends_at>w.starts_at)
ON CONFLICT DO NOTHING;
