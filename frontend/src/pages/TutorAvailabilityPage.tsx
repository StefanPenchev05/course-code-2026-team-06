import { Plus, Repeat } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { OneOffForm } from '../features/availability/OneOffForm';
import { UpcomingWindows } from '../features/availability/UpcomingWindows';
import { WeeklyRules } from '../features/availability/WeeklyRules';
import { useLiveRefresh } from '../shared/realtime';

/** A tutor manages when students can book them (#31). */
export function TutorAvailabilityPage() {
  // Any change (add, remove, edit, restore) reloads every list on the page.
  const [reloadKey, setReloadKey] = useState(0);
  const changed = () => setReloadKey((n) => n + 1);
  // Live (#92): bookings, cancellations and changes from another tab reach this page as
  // availability.changed for the tutor's own ID. A separate counter, so that the echo of the
  // tutor's own change doesn't hide the confirmation they just got.
  const { user } = useAuth();
  const [liveKey, setLiveKey] = useState(0);
  useLiveRefresh(['availability.changed'], () => setLiveKey((n) => n + 1), { entityId: user?.id });

  const [params] = useSearchParams();
  const view = params.get('view');
  if (view === 'weekly' || view === 'add')
    return (
      <section className="page reading planners">
        <Link className="back" to="/tutor/availability">
          ← My availability
        </Link>
        {view === 'weekly' ? (
          <WeeklyRules reloadKey={reloadKey} liveKey={liveKey} onChanged={changed} />
        ) : (
          <OneOffForm onAdded={changed} />
        )}
      </section>
    );
  return (
    <section className="page availability">
      <header className="row">
        <h1>My availability</h1>
        <div className="button-row">
          <Link className="button button--primary" to="?view=add">
            <Plus aria-hidden size={18} /> Add time
          </Link>
          <Link className="button button--outline" to="?view=weekly">
            <Repeat aria-hidden size={17} /> Weekly times
          </Link>
        </div>
      </header>
      <UpcomingWindows reloadKey={reloadKey} liveKey={liveKey} onChanged={changed} />
    </section>
  );
}
