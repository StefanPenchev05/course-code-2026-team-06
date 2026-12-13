import { Heading } from '../shared/components/Workspace';
import { Button } from '../shared/ui/Button';
import { useSearchParams } from 'react-router';
import { SessionList, type SessionTab } from '../features/bookings/SessionList';

const historyFilters = {
  REQUESTED: 'Waiting for tutor',
  ACCEPTED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  DECLINED: 'Declined',
  EXPIRED: 'Expired',
  NO_SHOW: 'No-show',
};

function selectedTab(show: string | null): SessionTab {
  if (show === 'all') return show;
  return show && Object.hasOwn(historyFilters, show) ? (show as keyof typeof historyFilters) : 'active';
}

/** My sessions (#32): sessions where I'm the student or the tutor, with status, role and cancellation. */
export function MySessionsPage() {
  const [params, setParams] = useSearchParams();
  const tab: SessionTab = selectedTab(params.get('show'));

  return (
    <section className="page schedule">
      <Heading title="My sessions" category="Schedule" />
      <div className="row">
        <div className="tabs" role="group" aria-label="Which sessions">
          <Button
            variant="ghost"
            type="button"
            className="tabs__tab"
            aria-pressed={tab === 'active'}
            onClick={() => setParams({}, { replace: true })}
          >
            Requested and confirmed
          </Button>
          <Button
            variant="ghost"
            type="button"
            className="tabs__tab"
            aria-pressed={tab !== 'active'}
            onClick={() => setParams({ show: 'all' }, { replace: true })}
          >
            All sessions
          </Button>
        </div>
        {tab !== 'active' && (
          <label className="session-filter">
            Session status
            <select value={tab} onChange={(event) => setParams({ show: event.target.value }, { replace: true })}>
              <option value="all">Every status</option>
              {Object.entries(historyFilters).map(([status, label]) => (
                <option key={status} value={status}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <SessionList key={tab} tab={tab} />
    </section>
  );
}
