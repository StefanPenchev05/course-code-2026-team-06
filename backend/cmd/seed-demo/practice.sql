-- A fresh set per Luxembourg demo day; a restart preserves any ratings and reports.
WITH scenarios(n, description, status) AS (
    VALUES (1, 'Demo practice: rate this session', 'COMPLETED'::session_status),
           (2, 'Demo practice: tutor did not attend', 'ACCEPTED'),
           (3, 'Demo practice: student did not attend', 'ACCEPTED')
), participants AS (
    SELECT 'f6000000-0000-4000-8000-000000000011'::uuid AS student,
           'f6000000-0000-4000-8000-000000000012'::uuid AS tutor
), identified AS (
    SELECT scenarios.*, md5('tutti:practice:' || (now() AT TIME ZONE 'Europe/Luxembourg')::date || ':' || n)::uuid AS id
    FROM scenarios
), missing AS (
    SELECT identified.*, row_number() OVER (ORDER BY n) AS position
    FROM identified WHERE NOT EXISTS (SELECT FROM tutoring_sessions s WHERE s.id = identified.id)
), free_hours AS (
    SELECT start_at, semester.id AS semester_id, row_number() OVER (ORDER BY start_at DESC) AS position
    FROM generate_series(date_trunc('hour', now()) - interval '72 hours',
                         date_trunc('hour', now()) - interval '1 hour', interval '1 hour') start_at
    JOIN semesters semester ON start_at >= semester.starts_at AND start_at + interval '1 hour' <= semester.ends_at
    CROSS JOIN participants p
    WHERE NOT EXISTS (SELECT FROM availability_slots a WHERE a.tutor_id = p.tutor
                      AND a.starts_at < start_at + interval '1 hour' AND start_at < a.ends_at)
      AND NOT EXISTS (SELECT FROM tutoring_sessions s WHERE (s.student_id IN (p.student,p.tutor) OR s.tutor_id IN (p.student,p.tutor))
                      AND s.starts_at < start_at + interval '1 hour' AND start_at < s.ends_at)
), practice AS (
    SELECT m.*, h.start_at, h.semester_id, p.*, md5('slot:' || m.id)::uuid AS slot_id
    FROM missing m JOIN free_hours h USING (position) CROSS JOIN participants p
), slots AS (
    INSERT INTO availability_slots (id,tutor_id,starts_at,ends_at,allowed_mode)
    SELECT slot_id,tutor,start_at,start_at + interval '1 hour','ONLINE' FROM practice
    RETURNING id,starts_at,ends_at
), sessions AS (
    INSERT INTO tutoring_sessions (id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,
        faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,status,requested_at,expires_at,
        responded_at,meeting_link,completed_at,completed_by_tutor_id)
    SELECT p.id,p.student,p.tutor,'f6000000-0000-4000-8000-000000000022',s.id,'f6000000-0000-4000-8000-000000000024',
           p.semester_id,'f6000000-0000-4000-8000-000000000001',s.starts_at,s.ends_at,60,'ONLINE','COURSE_REVIEW',
           p.description,p.status,s.starts_at - interval '72 hours',s.starts_at - interval '24 hours',
           s.starts_at - interval '48 hours','https://meeting.example.test/tutti-demo',
           CASE WHEN p.status = 'COMPLETED' THEN s.ends_at END, CASE WHEN p.status = 'COMPLETED' THEN p.tutor END
    FROM practice p JOIN slots s ON s.id = p.slot_id
    RETURNING *
)
INSERT INTO session_status_history (session_id,from_status,to_status,changed_at,actor_kind,changed_by_user_id)
SELECT s.id,e.previous,e.current,e.at,'USER',e.actor
FROM sessions s CROSS JOIN LATERAL (VALUES
    (NULL::session_status,'REQUESTED'::session_status,s.requested_at,s.student_id),
    ('REQUESTED','ACCEPTED',s.responded_at,s.tutor_id),
    ('ACCEPTED','COMPLETED',s.completed_at,s.tutor_id)
) e(previous,current,at,actor)
WHERE e.at IS NOT NULL;
