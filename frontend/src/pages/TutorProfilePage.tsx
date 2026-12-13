import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { Avatar } from '../shared/ui/Avatar';
import { BookingForm } from '../features/bookings/BookingForm';
import type { Session } from '../features/bookings/types';
import { tutorsApi } from '../features/tutors/api';
import { FreeTimes } from '../features/tutors/FreeTimes';
import { ratingText } from '../features/tutors/format';
import type { FreeSlot, TutorProfile } from '../features/tutors/types';
import { ApiError } from '../shared/api/client';
import { errorMessage } from '../shared/api/errors';
import { Alert, ContentSkeleton, Button } from '../shared/ui';

type Load = { id: string; status: 'ok'; profile: TutorProfile } | { id: string; status: 'error'; error: unknown };

/** A tutor's public profile (#29): what they teach, aggregate rating and free times. No grades. */
export function TutorProfilePage() {
  const { id = '' } = useParams();
  return <TutorProfileDetails key={id} id={id} />;
}

function TutorProfileDetails({ id }: { id: string }) {
  const [params] = useSearchParams();
  const { hash }=useLocation();
  const searchedSubject = params.get('subject_id');
  const [load, setLoad] = useState<Load | null>(null);
  // Booking (#32): step 1 picks a free time, step 2 fills in the form, step 3 sends it.
  const [chosen, setChosen] = useState<FreeSlot | null>(null);
  // The chosen time disappeared from the tutor's free times (live update, #92).
  const [choosingTime, setChoosingTime] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const chosenRef = useRef<FreeSlot | null>(null);
  useEffect(() => {
    chosenRef.current = chosen;
  }, [chosen]);
  const [booked, setBooked] = useState<Session | null>(null);
  const [freeTimesVersion, setFreeTimesVersion] = useState(0);
  const bookedRef = useRef<HTMLDivElement>(null);

  // The confirmation is above the form the student just sent; move focus (and the view) to it.
  useEffect(() => {
    if (booked) bookedRef.current?.focus();
  }, [booked]);

  useEffect(() => {
    const controller = new AbortController();
    tutorsApi.profile(id, controller.signal).then(
      (profile) => setLoad({ id, status: 'ok', profile }),
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({ id, status: 'error', error });
      },
    );
    return () => controller.abort();
  }, [id]);

  const backLink = (
    <p className="return">
      <Link to={params.size ? '/tutors?' + params.toString() : '/tutors'}>← Back to search</Link>
    </p>
  );

  const current = load?.id === id ? load : null;
  const loaded=current?.status==='ok';
  useEffect(()=>{
    if(loaded && hash==='#free-times-heading') document.getElementById('free-times-heading')?.focus();
  },[hash,loaded]);
  if (!current) return <ContentSkeleton layout="profile" label="Loading tutor…" />;

  if (current.status === 'error') {
    // 404: not a tutor, or not one this student can book (inactive, or no shared program subject).
    const notFound =
      current.error instanceof ApiError && (current.error.status === 404 || current.error.status === 422);
    return (
      <section className="page">
        <h1>{notFound ? 'Tutor not available' : "We couldn't load this tutor"}</h1>
        <Alert kind={notFound ? 'info' : 'error'}>
          {notFound
            ? "This tutor isn't available to you right now. They may have stopped tutoring."
            : errorMessage(current.error)}
        </Alert>
        {backLink}
      </section>
    );
  }

  const { profile } = current;
  const requesting = chosen !== null && !choosingTime;
  // Show the searched subject first.
  const offerings = [...profile.offerings].sort(
    (a, b) => Number(b.subject_id === searchedSubject) - Number(a.subject_id === searchedSubject),
  );

  return (
    <section className="page reading profile">
      {backLink}
      <div className="profile-layout" data-requesting={requesting || !!booked}>
        <div className="biography">
          <header className="profile-header">
            <Avatar name={profile.name} />
            <div>
              <h1>{profile.name}</h1>
              <p className="muted">Approved peer tutor</p>
            </div>
          </header>

          <div hidden={requesting || !!booked}>
            <p className="card__meta">{ratingText(profile)}</p>
            <Button className="jump-times" variant="secondary" onClick={()=>document.getElementById('free-times-heading')?.focus()}>View free times</Button>
            {profile.description && <p>{profile.description}</p>}

            <section aria-labelledby="offerings-heading">
              <h2 id="offerings-heading">Teaches</h2>
              <ul className="offerings-list">
                {offerings.map((offering) => (
                  <li key={offering.id} className="offering">
                    <h3 className="card__title">{offering.subject_name}</h3>
                    {/* For a first subject the API copies the description into the profile; don't repeat it. */}
                    {offering.description && offering.description !== profile.description && (
                      <p>{offering.description}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
        <div className="reserve">
          {booked && (
            <div ref={bookedRef} tabIndex={-1}>
              <Alert kind="success" title="Request sent">
                <p>
                  {profile.name} will confirm or decline your {booked.subject_name} session. You can follow it in{' '}
                  <Link to="/sessions">My sessions</Link>.
                </p>
              </Alert>
            </div>
          )}

          {/* Keep the availability watch mounted while the student writes a request. */}
          <div hidden={requesting || !!booked} className="time-picker">
            <FreeTimes
              tutorId={profile.id}
              selected={chosen}
              reloadKey={freeTimesVersion}
              onSelect={(slot) => {
                setBooked(null);
                setChoosingTime(false);
                setUnavailable(false);
                setChosen(slot);
              }}
              onSlots={(slots) => {
                // Re-check an open booking form against the fresh free times. Never claim the time was
                // booked by someone: the server only says it is no longer free.
                const current = chosenRef.current;
                const loaded=current?.status==='ok';
  useEffect(()=>{
    if(loaded && hash==='#free-times-heading') document.getElementById('free-times-heading')?.focus();
  },[hash,loaded]);
  if (!current) return;
                const start = new Date(current.starts_at).getTime();
                const same = slots.filter((slot) => slot.id === current.id);
                const fragment =
                  same.find(
                    (slot) => new Date(slot.starts_at).getTime() <= start && start < new Date(slot.ends_at).getTime(),
                  ) ?? same.find((slot) => new Date(slot.ends_at).getTime() > start);
                setUnavailable(!fragment);
                if (fragment) setChosen(fragment);
              }}
            />
          </div>
          {booked && (
            <Button variant="link" onClick={() => setBooked(null)}>
              View free times
            </Button>
          )}
          {chosen && (
            <div hidden={choosingTime}>
              <BookingForm
                // One form while booking this tutor: switching times keeps what was typed.
                key="booking"
                tutorName={profile.name}
                offerings={profile.offerings}
                window={chosen}
                unavailable={unavailable}
                active={!choosingTime}
                subjectId={searchedSubject}
                onCancel={() => {
                  setChoosingTime(true);
                  requestAnimationFrame(() => {
                    const picker = document.querySelector('.time-picker');
                    const next =
                      picker?.querySelector<HTMLElement>('.slot__button[aria-pressed=true]') ??
                      picker?.querySelector<HTMLElement>('.slot__button:enabled,button:enabled');
                    next?.focus();
                  });
                }}
                onBooked={(session) => {
                  setChosen(null);
                  setBooked(session);
                  // The booked time is no longer free.
                  setFreeTimesVersion((n) => n + 1);
                }}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
