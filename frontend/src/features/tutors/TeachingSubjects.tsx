import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { useLiveRefresh } from '../../shared/realtime';
import { Alert, Button, Spinner } from '../../shared/ui';
import { tutorsApi } from './api';
import type { Offering } from './types';

/** The owner's profile includes inactive subjects. Application history is not a list of active offerings. */
export function TeachingSubjects() {
  const [offerings, setOfferings] = useState<Offering[] | null>(null);
  const [failedRequest, setFailedRequest] = useState<number>();
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision((n) => n + 1);
  useLiveRefresh(['tutor_application.changed'], reload);
  useEffect(() => {
    const request = new AbortController();
    tutorsApi.profile('me', request.signal).then(
      (profile) => {
        if (!request.signal.aborted) {
          setOfferings(profile.offerings);
        }
      },
      () => {
        if (!request.signal.aborted) setFailedRequest(revision);
      },
    );
    return () => request.abort();
  }, [revision]);
  return (
    <section className="offerings" aria-labelledby="teaching-subjects">
      <header className="row">
        <h1 id="teaching-subjects">Subjects I teach</h1>
        <Link to="/tutor-applications?apply=1">
          <Plus size={16} aria-hidden /> Apply for a subject
        </Link>
      </header>
      {failedRequest === revision ? (
        <Alert
          action={
            <Button variant="link" onClick={reload}>
              Retry
            </Button>
          }
        >
          Couldn't load your approved subjects.
        </Alert>
      ) : !offerings ? (
        <Spinner label="Loading your subjects…" />
      ) : offerings.length === 0 ? (
        <p>No approved subjects yet.</p>
      ) : (
        <ul>
          {offerings.map((item) => (
            <li key={item.id}>
              <div>
                <h3>{item.subject_name}</h3>
                {item.description && <p>{item.description}</p>}
              </div>
              <span className={item.active ? 'badge badge--active' : 'badge'}>
                {item.active ? 'Active' : 'Inactive'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
