-- Local demo only. The faculty carries the University of Luxembourg's name; programs,
-- subjects and people are invented. The Go command owns the transaction and password hashing.
INSERT INTO faculties (id,name) VALUES
('f6000000-0000-4000-8000-000000000001','Faculty of Science, Technology and Medicine');
INSERT INTO programs (id,faculty_id,name,level) VALUES
('f6000000-0000-4000-8000-000000000002','f6000000-0000-4000-8000-000000000001','Bachelor in Computer Science','BACHELOR'),
('f6000000-0000-4000-8000-000000000004','f6000000-0000-4000-8000-000000000001','Master in Data Science','MASTER');
INSERT INTO subjects (id,code,name) VALUES
('f6000000-0000-4000-8000-000000000003','INFO-202','Software Engineering');
INSERT INTO program_subjects VALUES
('f6000000-0000-4000-8000-000000000002','f6000000-0000-4000-8000-000000000003'),
('f6000000-0000-4000-8000-000000000004','f6000000-0000-4000-8000-000000000003');
INSERT INTO users (id,name,email,password_hash) VALUES
('f6000000-0000-4000-8000-000000000010','Demo Coordinator','coordinator@example.test',nullif(current_setting('tutti.demo_password_hash',true),'')),
('f6000000-0000-4000-8000-000000000011','Demo Student','student@example.test',nullif(current_setting('tutti.demo_password_hash',true),'')),
('f6000000-0000-4000-8000-000000000012','Demo Tutor','tutor@example.test',nullif(current_setting('tutti.demo_password_hash',true),'')),
('f6000000-0000-4000-8000-000000000013','Demo Pending Student','pending@example.test',nullif(current_setting('tutti.demo_password_hash',true),''));
INSERT INTO coordinators (user_id,employee_number,faculty_id) VALUES
('f6000000-0000-4000-8000-000000000010','TUTTI-DEMO-C1','f6000000-0000-4000-8000-000000000001');
INSERT INTO students (user_id,student_number,program_id) VALUES
('f6000000-0000-4000-8000-000000000011','TUTTI-DEMO-S1','f6000000-0000-4000-8000-000000000004'),
('f6000000-0000-4000-8000-000000000012','TUTTI-DEMO-S2','f6000000-0000-4000-8000-000000000002'),
('f6000000-0000-4000-8000-000000000013','TUTTI-DEMO-S3','f6000000-0000-4000-8000-000000000002');
INSERT INTO student_verifications (student_id,faculty_id,status,reviewed_at,reviewed_by_coordinator_id)
SELECT user_id,'f6000000-0000-4000-8000-000000000001','APPROVED',now(),'f6000000-0000-4000-8000-000000000010'
FROM students WHERE user_id IN ('f6000000-0000-4000-8000-000000000011','f6000000-0000-4000-8000-000000000012');
INSERT INTO student_verifications (student_id,faculty_id) VALUES
('f6000000-0000-4000-8000-000000000013','f6000000-0000-4000-8000-000000000001');
INSERT INTO tutor_profiles (student_id,description,approved_at) VALUES
('f6000000-0000-4000-8000-000000000012','I help with software design, testing and team projects.',now());
INSERT INTO tutor_applications (id,student_id,faculty_id,description,status,reviewed_at,reviewed_by_coordinator_id) VALUES
('f6000000-0000-4000-8000-000000000020','f6000000-0000-4000-8000-000000000012','f6000000-0000-4000-8000-000000000001','I enjoyed this course and often explain design patterns to classmates.','APPROVED',now(),'f6000000-0000-4000-8000-000000000010');
INSERT INTO tutor_qualifications (id,application_id,subject_id,grade,student_id) VALUES
('f6000000-0000-4000-8000-000000000021','f6000000-0000-4000-8000-000000000020','f6000000-0000-4000-8000-000000000003',18.00,'f6000000-0000-4000-8000-000000000012');
INSERT INTO tutor_offerings (id,tutor_id,subject_id,qualification_id,description) VALUES
('f6000000-0000-4000-8000-000000000022','f6000000-0000-4000-8000-000000000012','f6000000-0000-4000-8000-000000000003','f6000000-0000-4000-8000-000000000021','Design patterns, testing and team projects');

-- A finished session gives the student one legitimate feedback opportunity.
INSERT INTO session_policies (id) VALUES ('f6000000-0000-4000-8000-000000000024');
INSERT INTO semesters (id,name,starts_at,ends_at)
SELECT 'f6000000-0000-4000-8000-000000000023','Current semester',date_trunc('day',now())-interval '4 days',date_trunc('day',now())+interval '30 days';
INSERT INTO availability_slots (id,tutor_id,starts_at,ends_at,allowed_mode)
VALUES ('f6000000-0000-4000-8000-000000000025','f6000000-0000-4000-8000-000000000012',
        now()-interval '4 hours',now()-interval '3 hours','ONLINE');
INSERT INTO tutoring_sessions (id,student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,
    faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,status,requested_at,expires_at,
    responded_at,meeting_link,completed_at,completed_by_tutor_id)
SELECT 'f6000000-0000-4000-8000-000000000026','f6000000-0000-4000-8000-000000000011',tutor_id,
       'f6000000-0000-4000-8000-000000000022',id,'f6000000-0000-4000-8000-000000000024',
       'f6000000-0000-4000-8000-000000000023','f6000000-0000-4000-8000-000000000001',
       starts_at,ends_at,60,'ONLINE','COURSE_REVIEW','Review of the design patterns exercise','COMPLETED',
       starts_at-interval '72 hours',starts_at-interval '24 hours',starts_at-interval '48 hours',
       'https://meeting.example.test/tutti-demo',ends_at,tutor_id
FROM availability_slots WHERE id='f6000000-0000-4000-8000-000000000025';
INSERT INTO session_status_history (session_id,from_status,to_status,changed_at,actor_kind,changed_by_user_id)
SELECT id, events.previous, events.current, events.at, 'USER', events.actor
FROM tutoring_sessions CROSS JOIN LATERAL (VALUES
    (NULL::session_status,'REQUESTED'::session_status,requested_at,student_id),
    ('REQUESTED','ACCEPTED',responded_at,tutor_id),
    ('ACCEPTED','COMPLETED',completed_at,tutor_id)
) AS events(previous,current,at,actor)
WHERE id='f6000000-0000-4000-8000-000000000026';
-- One fictional sponsor for the plain-text acknowledgement at the bottom of every page (FR22, D18).
INSERT INTO sponsors (id,name,branding_info)
VALUES ('f6000000-0000-4000-8000-000000000027','Example Learning Foundation (demo)','Fictional local demo sponsor');
