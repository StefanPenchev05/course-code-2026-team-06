import { Link } from 'react-router';
import { useState } from 'react';
import { TeachingNavigation } from '../app/WorkspaceNavigation';
import { useAuth } from '../features/auth/AuthContext';
import { OneOffForm } from '../features/availability/OneOffForm';
import { UpcomingWindows } from '../features/availability/UpcomingWindows';
import { WeeklyRules } from '../features/availability/WeeklyRules';
import { TutorQueues } from '../features/bookings/TutorQueues';
import { BookingCalendar } from '../features/calendar/BookingCalendar';
import { CalendarDialog } from '../features/calendar/CalendarDialog';
import { useLiveRefresh } from '../shared/realtime';
import '../styles/teaching.css';

export function TutorAvailabilityPage() {
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const [revision, setRevision] = useState(0);
  const [liveKey, setLiveKey] = useState(0);
  const changed = () => setRevision((n) => n + 1);
  useLiveRefresh(['availability.changed'], () => setLiveKey((n) => n + 1), { entityId: user?.id });

  return (
    <section className="page teaching-page">
      <header className="teaching-page__header">
        <div><h1>Teaching</h1><p>Manage your availability and review incoming tutoring requests.</p></div>
      </header>
      <TeachingNavigation />
      <div className="teaching-planner">
        <div className="teaching-planner__calendar">
          {user && <BookingCalendar userId={user.id} manageAvailability availabilityPlanner={{ revision, onChanged: changed, onAdd: () => setAdding(true) }} />}
          <WeeklyRules reloadKey={revision} liveKey={liveKey} onChanged={changed} />
        </div>
        <section className="teaching-planner__requests">
          <header><h2>Teaching requests</h2><p>Review and respond to session requests.</p></header>
          <TutorQueues foldNotes />
        </section>
      </div>
      <div className="teaching-window-history">
        <UpcomingWindows reloadKey={revision} liveKey={liveKey} onChanged={changed} />
        <Link className="button button--secondary" to="/calendar">Manage in calendar</Link>
      </div>
      {adding && <CalendarDialog title="Add availability" onClose={() => setAdding(false)}><OneOffForm onAdded={changed} /></CalendarDialog>}
    </section>
  );
}
