-- Large synthetic demo catalog. Invoke only through rebuild.py large or infra/docker-init.py.
-- Faculties carry the University of Luxembourg's names; programs, subjects and people are invented.
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(6002027);
DO $guard$
BEGIN
 IF current_database() <> 'tutti_demo' OR current_setting('application_name') <> 'tutti-rebuild-seed'
    OR NOT EXISTS (SELECT FROM users WHERE id='f6000000-0000-4000-8000-000000000011' AND email='student@example.test') THEN
   RAISE EXCEPTION 'Requires the isolated seeded rebuild demo';
 END IF;
END $guard$;
CREATE FUNCTION pg_temp.fixture(kind text, n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS
$$ SELECT md5('rebuild:'||kind||':'||n)::uuid $$;
SELECT EXISTS(SELECT FROM sponsors WHERE id=md5('rebuild:sponsor:2')::uuid) AS installed \gset
\if :installed
\echo Large demo catalog already installed.
\else
CREATE TEMP TABLE f ON COMMIT DROP AS SELECT 0 n, faculty_id id, user_id coordinator FROM coordinators
WHERE user_id='f6000000-0000-4000-8000-000000000010';
INSERT INTO f SELECT i,pg_temp.fixture('faculty',i),pg_temp.fixture('coord',i) FROM generate_series(1,2) i;
INSERT INTO faculties SELECT id,(ARRAY['Faculty of Humanities, Education and Social Sciences','Faculty of Law, Economics and Finance'])[n] FROM f WHERE n>0;
INSERT INTO users(id,name,email) SELECT coordinator,(ARRAY['Robin Meyer','Taylor Laurent'])[n],'faculty'||n||'@example.test' FROM f WHERE n>0;
INSERT INTO coordinators SELECT coordinator,'DEMO-C'||n,id FROM f WHERE n>0;
CREATE TEMP TABLE p ON COMMIT DROP AS SELECT i, f.id faculty, f.coordinator,
 CASE i WHEN 0 THEN 'f6000000-0000-4000-8000-000000000002'::uuid WHEN 1 THEN 'f6000000-0000-4000-8000-000000000004'::uuid ELSE pg_temp.fixture('program',i) END id
 FROM generate_series(0,8) i JOIN f ON f.n=i/3;
INSERT INTO programs SELECT id,faculty,(ARRAY['Bachelor in Mathematics','Bachelor in Psychology','Master in Contemporary European History','Bachelor in European Culture','Bachelor in Law','Master in Banking and Finance','Bachelor in Economics and Management'])[i-1],
 (CASE WHEN i%3=1 THEN 'MASTER' ELSE 'BACHELOR' END)::degree_level FROM p WHERE i>=2;
CREATE TEMP TABLE subjects_seed ON COMMIT DROP AS SELECT i,pg_temp.fixture('subject',i) id,
 (ARRAY['Linear Algebra','Research Methods','Applied Statistics','Data Structures','Design Theory','Public Economics','Discrete Mathematics','Systems Biology','Urban History','Visual Culture','Materials Science','Organic Chemistry','Interaction Design'])[1+(i-1)%13] || (ARRAY[' I',' II',' Seminar'])[1+(i-1)/13] name
 FROM generate_series(1,39) i;
INSERT INTO subjects SELECT id,'PEER-'||lpad(i::text,3,'0'),name FROM subjects_seed;
INSERT INTO program_subjects SELECT p.id,s.id FROM p CROSS JOIN subjects_seed s WHERE p.i=1 OR p.i%3=s.i%3;
INSERT INTO program_subjects SELECT id,'f6000000-0000-4000-8000-000000000003'::uuid FROM p ON CONFLICT DO NOTHING;
CREATE TEMP TABLE people ON COMMIT DROP AS SELECT n, pg_temp.fixture('person',n) id, p.id program,p.faculty,p.coordinator,
 (ARRAY['Mira','Noa','Alex','Imani','Jules','Ellis','Leona','Amir','Lina','Oscar','Iris','Sasha','Theo','Yara','Luca'])[1+(n-1)%15]||' '||
 (ARRAY['Martin','Silva','Laurent','Keller','Diallo','Novak','Pinto','Rossi','Khan','Weber'])[1+(n-1)/15] name
 FROM generate_series(1,147) n JOIN p ON p.i=(n-1)%9;
INSERT INTO users(id,name,email,created_at) SELECT id,name,'peer'||n||'@example.test',now()-interval '170 days' FROM people;
INSERT INTO students SELECT id,'DEMO-S'||n,program FROM people;
INSERT INTO student_verifications(student_id,faculty_id,status,submitted_at,reviewed_at,reviewed_by_coordinator_id)
 SELECT id,faculty,'APPROVED',now()-interval '169 days',now()-interval '168 days',coordinator FROM people;
CREATE TEMP TABLE teachers ON COMMIT DROP AS SELECT people.*,
 CASE WHEN n%3=1 THEN 'f6000000-0000-4000-8000-000000000003'::uuid ELSE
 (SELECT s.id FROM subjects_seed s JOIN program_subjects ps ON ps.subject_id=s.id WHERE ps.program_id=people.program ORDER BY (s.i+people.n)%39 LIMIT 1) END subject
 FROM people WHERE n<=29;
INSERT INTO tutor_profiles(student_id,description,approved_at) SELECT id,
 (ARRAY['I work through practice problems with you, one step at a time.','Bring a tricky exercise and we can compare approaches.','I use diagrams and worked examples to unpack new concepts.'])[1+n%3],now()-interval '160 days' FROM teachers;
INSERT INTO tutor_applications(id,student_id,faculty_id,description,status,submitted_at,reviewed_at,reviewed_by_coordinator_id)
 SELECT pg_temp.fixture('app',n),id,faculty,'Peer study sessions and exam preparation.','APPROVED',now()-interval '162 days',now()-interval '160 days',coordinator FROM teachers;
INSERT INTO tutor_qualifications(id,application_id,subject_id,grade,student_id)
 SELECT pg_temp.fixture('qualification',n),pg_temp.fixture('app',n),subject,16+n%5,id FROM teachers;
INSERT INTO tutor_offerings(id,tutor_id,subject_id,qualification_id,description)
 SELECT pg_temp.fixture('offering',n),id,subject,pg_temp.fixture('qualification',n),
 (ARRAY['Weekly revision and exam practice','Guided exercises and coursework','Study planning and concept review'])[1+n%3] FROM teachers;
INSERT INTO tutor_applications(id,student_id,faculty_id,description)
 SELECT pg_temp.fixture('app',n),id,faculty,'I would like to lead small revision sessions.' FROM people WHERE n BETWEEN 30 AND 35;
INSERT INTO tutor_qualifications(id,application_id,subject_id,grade,student_id)
 SELECT pg_temp.fixture('qualification',n),pg_temp.fixture('app',n),'f6000000-0000-4000-8000-000000000003',17.5,id FROM people WHERE n BETWEEN 30 AND 35;
INSERT INTO semesters(id,name,starts_at,ends_at) VALUES(pg_temp.fixture('term',1),'Previous semester',now()-interval '150 days',now()-interval '30 days');
CREATE TEMP TABLE lessons ON COMMIT DROP AS SELECT i,t.id tutor,t.faculty,pg_temp.fixture('offering',t.n) offering,
 (SELECT l.id FROM people l JOIN program_subjects ps ON ps.program_id=l.program AND ps.subject_id=t.subject WHERE l.n>35 ORDER BY (l.n+i)%147 LIMIT 1) student,
 date_trunc('day',now())-interval '125 days'+i*interval '3 hours' start
 FROM generate_series(1,399) i JOIN teachers t ON t.n=1+(i-1)%29;
INSERT INTO availability_slots(id,tutor_id,starts_at,ends_at,allowed_mode)
 SELECT pg_temp.fixture('past-slot',i),tutor,start,start+interval '1 hour','ONLINE' FROM lessons;
INSERT INTO tutoring_sessions(id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,status,requested_at,expires_at,responded_at,meeting_link,completed_at,completed_by_tutor_id)
 SELECT pg_temp.fixture('session',i),student,tutor,offering,pg_temp.fixture('past-slot',i),'f6000000-0000-4000-8000-000000000024',pg_temp.fixture('term',1),faculty,start,start+interval '1 hour',60,'ONLINE','COURSE_REVIEW','Review of course exercises','COMPLETED',start-interval '72 hours',start-interval '24 hours',start-interval '48 hours','https://meeting.example.test/studio',start+interval '1 hour',tutor FROM lessons;
INSERT INTO session_status_history(session_id,from_status,to_status,changed_at,actor_kind,changed_by_user_id)
 SELECT pg_temp.fixture('session',i),event.before::session_status,event.after::session_status,event.at,'USER',event.actor FROM lessons
 CROSS JOIN LATERAL (VALUES(NULL,'REQUESTED',start-interval '72 hours',student),('REQUESTED','ACCEPTED',start-interval '48 hours',tutor),('ACCEPTED','COMPLETED',start+interval '1 hour',tutor)) event(before,after,at,actor);
INSERT INTO feedback(session_id,rating,comment,created_at) SELECT pg_temp.fixture('session',i),3+i%3,'The worked examples helped me revise.',start+interval '2 hours' FROM lessons WHERE i<=80;
INSERT INTO issue_reports(id,reporter_user_id,faculty_id,session_id,description) SELECT pg_temp.fixture('issue',i),student,faculty,pg_temp.fixture('session',i),'Please clarify the arrangements for this study session.' FROM lessons WHERE i<=20;
INSERT INTO issue_status_history(issue_report_id,to_status,actor_kind,changed_by_user_id)
 SELECT pg_temp.fixture('issue',i),'OPEN','USER',student FROM lessons WHERE i<=20;
INSERT INTO sponsors(id,name,branding_info) VALUES(pg_temp.fixture('sponsor',2),'Campus Learning Trust','Fictional sponsor');
\endif
-- Each load refreshes the coming week. Existing windows and reservations are preserved.
WITH future AS (
 SELECT o.tutor_id,n,(current_date+d+time '09:00') AT TIME ZONE 'Europe/Luxembourg' start
 FROM generate_series(1,29) n JOIN tutor_offerings o ON o.id=pg_temp.fixture('offering',n)
 CROSS JOIN generate_series(1,7) d
)
INSERT INTO availability_slots(id,tutor_id,starts_at,ends_at,allowed_mode)
 SELECT md5('studio-window:'||tutor_id||':'||start)::uuid,tutor_id,start,start+interval '6 hours',
 (CASE n%3 WHEN 0 THEN 'ONLINE' WHEN 1 THEN 'BOTH' ELSE 'ONSITE' END)::slot_mode
 FROM future f WHERE NOT EXISTS (SELECT FROM availability_slots a WHERE a.tutor_id=f.tutor_id
 AND tstzrange(a.starts_at,a.ends_at,'[)') && tstzrange(f.start,f.start+interval '6 hours','[)')) ON CONFLICT DO NOTHING;

SELECT EXISTS(SELECT FROM semesters WHERE id=pg_temp.fixture('quiet-term',1)) AS scenarios \gset
\if :scenarios
\echo Scenario histories already installed.
\else
INSERT INTO semesters(id,name,starts_at,ends_at) VALUES (pg_temp.fixture('quiet-term',1),'Pilot semester',now()-interval '230 days',now()-interval '180 days');
-- Three recent sessions enable the attendance inbox and an evidenced two-incident flag.
CREATE TEMP TABLE examples ON COMMIT DROP AS SELECT i,pg_temp.fixture('case-session',i) id,pg_temp.fixture('case-slot',i) slot,
 pg_temp.fixture('person',37) student, 'f6000000-0000-4000-8000-000000000012'::uuid tutor,
 'f6000000-0000-4000-8000-000000000010'::uuid staff,'f6000000-0000-4000-8000-000000000001'::uuid faculty,
 'f6000000-0000-4000-8000-000000000023'::uuid term,now()-interval '36 hours'+i*interval '3 hours' start
 FROM generate_series(1,3) i;
INSERT INTO availability_slots(id,tutor_id,starts_at,ends_at,allowed_mode) SELECT slot,tutor,start,start+interval '1 hour','ONLINE' FROM examples;
INSERT INTO tutoring_sessions(id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,status,requested_at,expires_at,responded_at,meeting_link)
 SELECT id,student,tutor,'f6000000-0000-4000-8000-000000000022',slot,'f6000000-0000-4000-8000-000000000024',term,faculty,start,start+interval '1 hour',60,'ONLINE','HOMEWORK','Problem set study session',
 (CASE WHEN i<3 THEN 'NO_SHOW' ELSE 'ACCEPTED' END)::session_status,start-interval '72 hours',start-interval '24 hours',start-interval '48 hours','https://meeting.example.test/homework' FROM examples;
INSERT INTO session_status_history(session_id,from_status,to_status,changed_at,actor_kind,changed_by_user_id)
 SELECT id,v.prev::session_status,v.next::session_status,v.at,'USER',v.actor FROM examples CROSS JOIN LATERAL
 (VALUES(NULL,'REQUESTED',start-interval '72 hours',student),('REQUESTED','ACCEPTED',start-interval '48 hours',tutor)) v(prev,next,at,actor);
INSERT INTO attendance_reports(id,session_id,reporter_user_id,absent_user_id,status,details,reported_at,reviewed_at,reviewed_by_coordinator_id,resolution_note)
 SELECT pg_temp.fixture('attendance',i),id,tutor,student,(CASE WHEN i<3 THEN 'CONFIRMED' ELSE 'PENDING' END)::attendance_report_status,
 'The learner did not join the scheduled meeting.',start+interval '70 minutes',CASE WHEN i<3 THEN start+interval '2 hours' END,
 CASE WHEN i<3 THEN staff END,CASE WHEN i<3 THEN 'Coordinator reviewed both accounts and confirmed the absence.' END FROM examples;
INSERT INTO session_status_history(session_id,from_status,to_status,changed_at,actor_kind,changed_by_user_id,reason)
 SELECT id,'ACCEPTED','NO_SHOW',start+interval '2 hours','USER',staff,'Attendance decision confirmed.' FROM examples WHERE i<3;
INSERT INTO user_violations(id,user_id,semester_id,session_id,kind,occurred_at,recorded_at,attendance_report_id,confirmed_by_coordinator_id,actor_kind,recorded_by_user_id,home_faculty_id)
 SELECT pg_temp.fixture('strike',i),student,term,id,'NO_SHOW',start+interval '1 hour',start+interval '2 hours',pg_temp.fixture('attendance',i),staff,'USER',staff,faculty FROM examples WHERE i<3;
INSERT INTO user_semester_flags(user_id,semester_id,faculty_id,flagged_at,actor_kind,first_violation_id,second_violation_id)
 SELECT student,term,faculty,start+interval '2 hours','SYSTEM',pg_temp.fixture('strike',1),pg_temp.fixture('strike',2) FROM examples WHERE i=2;
UPDATE tutor_applications SET status='REJECTED',reviewed_at=now(),reviewed_by_coordinator_id=(SELECT user_id FROM coordinators WHERE faculty_id=tutor_applications.faculty_id),
 rejection_reason='The application did not include enough subject-specific experience.' WHERE id=pg_temp.fixture('app',35);
INSERT INTO application_status_history(application_id,to_status,changed_at,actor_kind,changed_by_user_id)
 SELECT a.id,'PENDING',a.submitted_at,'USER',a.student_id FROM generate_series(1,35) n JOIN tutor_applications a ON a.id=pg_temp.fixture('app',n);
INSERT INTO application_status_history(application_id,from_status,to_status,changed_at,actor_kind,changed_by_user_id,reason)
 SELECT a.id,'PENDING',a.status,a.reviewed_at,'USER',a.reviewed_by_coordinator_id,a.rejection_reason FROM generate_series(1,35) n JOIN tutor_applications a ON a.id=pg_temp.fixture('app',n) WHERE a.status<>'PENDING';
UPDATE issue_reports SET status='RESOLVED',resolved_at=now(),handled_by_coordinator_id=(SELECT user_id FROM coordinators WHERE faculty_id=issue_reports.faculty_id),
 resolution_note='Confirmed the meeting arrangements with both participants.' WHERE id=pg_temp.fixture('issue',1);
INSERT INTO issue_status_history(issue_report_id,from_status,to_status,actor_kind,changed_by_user_id)
 SELECT id,'OPEN','RESOLVED','USER',handled_by_coordinator_id FROM issue_reports WHERE id=pg_temp.fixture('issue',1);
\endif
-- A pending request whose deadline has just passed exercises the actual expiry worker.
SELECT EXISTS(SELECT FROM tutoring_sessions WHERE id=pg_temp.fixture('expired-example',1)) AS expiry_seeded \gset
\if :expiry_seeded
\else
WITH new_window AS (
 INSERT INTO availability_slots(id,tutor_id,starts_at,ends_at,allowed_mode)
 SELECT pg_temp.fixture('expiry-slot',1), 'f6000000-0000-4000-8000-000000000012',
   (current_date+5+time '21:00') AT TIME ZONE 'Europe/Luxembourg',(current_date+5+time '22:00') AT TIME ZONE 'Europe/Luxembourg','ONLINE' RETURNING *
), request AS (
 INSERT INTO tutoring_sessions(id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,faculty_id,
   starts_at,ends_at,duration_minutes,mode,purpose,description,requested_at,expires_at)
 SELECT pg_temp.fixture('expired-example',1),pg_temp.fixture('person',37),tutor_id,'f6000000-0000-4000-8000-000000000022',
 id,'f6000000-0000-4000-8000-000000000024','f6000000-0000-4000-8000-000000000023','f6000000-0000-4000-8000-000000000001',
 starts_at,ends_at,60,'ONLINE','COURSE_REVIEW','Revision request awaiting its deadline',now()-interval '49 hours',now()-interval '1 hour' FROM new_window RETURNING *
)
INSERT INTO session_status_history(session_id,to_status,changed_at,actor_kind,changed_by_user_id)
 SELECT id,'REQUESTED',requested_at,'USER',student_id FROM request;
\endif
COMMIT;
