import { Link } from 'react-router';
import { CalendarPlus, ChartColumn } from 'lucide-react';
import { Heading } from '../shared/components/Workspace';
import { TutorQueues } from '../features/bookings/TutorQueues';
import { TeachingSubjects } from '../features/tutors/TeachingSubjects';

export function TeachingPage() {
  return (
    <section className="page teaching">
      <Heading
        category="Tutor"
        title="Teaching"
        action={
          <div className="button-row">
            <Link to="/tutor/activity" className="button button--secondary">
              <ChartColumn aria-hidden size={18} />
              View teaching activity
            </Link>
            <Link className="button button--primary" to="/tutor/availability">
              <CalendarPlus aria-hidden size={18} />
              Manage availability
            </Link>
          </div>
        }
      />
      <TutorQueues />
      <TeachingSubjects />
    </section>
  );
}
