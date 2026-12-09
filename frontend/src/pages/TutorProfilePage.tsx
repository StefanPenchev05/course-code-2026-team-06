import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { BookingForm } from '../features/bookings/BookingForm';
import type { Session } from '../features/bookings/types';
import { tutorsApi } from '../features/tutors/api';
import { FreeTimes } from '../features/tutors/FreeTimes';
import { ratingText } from '../features/tutors/format';
import type { FreeSlot, TutorProfile } from '../features/tutors/types';
import { ApiError } from '../shared/api/client';
import { errorMessage } from '../shared/api/errors';
import { Alert, Icon, Initials, PageLoader } from '../shared/ui';

type Load = { id: string; status: 'ok'; profile: TutorProfile } | { id: string; status: 'error'; error: unknown };

/** A tutor's public profile (#29): what they teach, aggregate rating and free times. No grades. */
export function TutorProfilePage() {
  const { id = '' } = useParams();
  return <TutorProfile key={id} id={id} />;
}

function TutorProfile({ id }: { id: string }) {
  const [params] = useSearchParams();
  const searchedSubject = params.get('subject_id');
  const [load, setLoad] = useState<Load | null>(null);
  // Booking (#32): step 1 picks a free time, step 2 fills in the form, step 3 sends it.
  const [chosen, setChosen] = useState<FreeSlot | null>(null);
  const [selection, setSelection] = useState(0);
  const [browsingTimes, setBrowsingTimes] = useState(true);
  const freeTimesHeading = useRef<HTMLHeadingElement>(null);
  // The chosen time disappeared from the tutor's free times (live update, #92).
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

  const search = params.toString();
  const backLink = (
    <p className="back-link">
      <Link to={search ? `/tutors?${search}` : '/tutors'}>← Back to search</Link>
    </p>
  );

  const current = load?.id === id ? load : null;
  if (!current) return <PageLoader label="Loading tutor…" />;

  if (current.status === 'error') {
    // 404: not a tutor, or not one this student can book (inactive, or no shared program subject).
    const notFound = current.error instanceof ApiError && (current.error.status === 404 || current.error.status === 422);
    return (
      <section className="page">
        <h1>{notFound ? 'Tutor not available' : "We couldn't load this tutor"}</h1>
        <Alert kind={notFound ? 'info' : 'error'}>
          {notFound ? "This tutor isn't available to you right now. They may have stopped tutoring." : errorMessage(current.error)}
        </Alert>
        {backLink}
      </section>
    );
  }

  const { profile } = current;
  // Show the searched subject first.
  const offerings = [...profile.offerings].sort(
    (a, b) => Number(b.subject_id === searchedSubject) - Number(a.subject_id === searchedSubject),
  );

  return (
    <section className="page tutor-profile">
      {backLink}
      <div className="profile-workspace">
        <aside className="profile-summary" aria-label="Tutor and courses">
          <header className="profile-heading">
            <Initials name={profile.name} />
            <p className="profile-heading__role"><Icon name="verify" />Approved tutor</p>
            <h1>{profile.name}</h1>
            <p className="card__meta">{ratingText(profile)}</p>
            {profile.description && <p className="preserve-lines">{profile.description}</p>}
          </header>
          <section className="profile-subjects" aria-labelledby="offerings-heading">
            <h2 id="offerings-heading">Teaches</h2>
            <ul className="profile-subjects__list">
              {offerings.map((offering) => (
                <li key={offering.id}>
                  <h3>{offering.subject_name}</h3>
                  {offering.description && offering.description !== profile.description && <p className="preserve-lines">{offering.description}</p>}
                </li>
              ))}
            </ul>
          </section>
          <Link className="profile-calendar-link" to={`/tutors/${encodeURIComponent(id)}/calendar${search ? `?${search}` : ''}`}>Open availability calendar</Link>
        </aside>

        <div className="profile-schedule">
          {booked && (
            <div ref={bookedRef} tabIndex={-1}>
              <Alert kind="success" title="Request sent">
                <p>
                  Awaiting tutor confirmation for your {booked.subject_name} session with {profile.name}. You can follow it in{' '}
                  <Link to="/sessions">My sessions</Link>.
                </p>
              </Alert>
            </div>
          )}

          <div className="booking-desk" data-compact={Boolean(chosen && !unavailable && !browsingTimes)}>
            <FreeTimes
              tutorId={profile.id}
              headingRef={freeTimesHeading}
              selected={unavailable ? null : chosen}
              reloadKey={freeTimesVersion}
              onSelect={(slot) => {
                setBooked(null);
                setUnavailable(false);
                setChosen(slot);
                setBrowsingTimes(false);
                setSelection((value) => value + 1);
              }}
              onSlots={(slots) => {
                // Keep the draft and its focus when a live update changes the selected fragment.
                const current = chosenRef.current;
                if (!current) return;
                const start = new Date(current.starts_at).getTime();
                const same = slots.filter((slot) => slot.id === current.id);
                const fragment =
                  same.find((slot) => new Date(slot.starts_at).getTime() <= start && start < new Date(slot.ends_at).getTime()) ??
                  same.find((slot) => new Date(slot.ends_at).getTime() > start);
                setUnavailable(!fragment);
                if (fragment) setChosen(fragment);
              }}
            />

            {chosen && (
              <BookingForm
                tutorName={profile.name}
                offerings={profile.offerings}
                window={chosen}
                selection={selection}
                unavailable={unavailable}
                subjectId={searchedSubject}
                onConflict={() => setFreeTimesVersion((n) => n + 1)}
                onCancel={() => {
                  setBrowsingTimes(true);
                  freeTimesHeading.current?.focus();
                }}
                onBooked={(session) => {
                  setChosen(null);
                  setBooked(session);
                  setFreeTimesVersion((n) => n + 1);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
