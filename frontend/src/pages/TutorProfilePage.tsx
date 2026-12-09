import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { BookingForm } from '../features/bookings/BookingForm';
import type { Session } from '../features/bookings/types';
import { tutorsApi } from '../features/tutors/api';
import { FreeTimes } from '../features/tutors/FreeTimes';
import { ratingText } from '../features/tutors/format';
import type { FreeSlot, TutorProfile } from '../features/tutors/types';
import { ApiError } from '../shared/api/client';
import { errorMessage } from '../shared/api/errors';
import { Alert, Icon, Initials, PageLoader } from '../shared/ui';

import '../styles/profile.css';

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
  const { hash } = useLocation();
  const biography = useRef<HTMLElement>(null);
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

  useEffect(() => {
    if (load?.status !== 'ok') return;
    if (hash === '#booking') freeTimesHeading.current?.focus();
    if (hash === '#profile') biography.current?.focus();
  }, [hash, load]);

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
      <div className="tutor-booking-layout">
        <header className="tutor-identity">
          <Initials name={profile.name} />
          <div className="tutor-identity__name">
            <div><h1>{profile.name}</h1><span className="approval-mark"><Icon name="verify" />Approved tutor</span></div>
            <p><Icon name="academy" />Peer tutor</p>
          </div>
          <div className="tutor-identity__facts">
            <span><Icon name="book" /><strong>{offerings.length}</strong><small>{offerings.length === 1 ? 'Subject' : 'Subjects'}</small></span>
            <span><Icon name="chart" /><strong>{ratingText(profile)}</strong><small>Student ratings</small></span>
          </div>
        </header>
        <nav className="tutor-profile-tabs" aria-label="Tutor profile sections">
          <Link to={{ search: search ? '?' + search : '', hash: '#profile' }} className={hash !== '#booking' ? 'selected' : undefined}>Profile</Link>
          <Link to={{ search: search ? '?' + search : '', hash: '#booking' }} className={hash === '#booking' ? 'selected' : undefined}>Availability &amp; booking</Link>
        </nav>
        <section ref={biography} className="tutor-biography" id="profile" tabIndex={-1} aria-label="Tutor and courses">
          {profile.description && <><h2>About</h2><p className="preserve-lines">{profile.description}</p></>}
          <h2>Supported subjects</h2>
          <ul className="profile-offerings">
            {offerings.map((offering) => (
              <li key={offering.id}>
                <h3>{offering.subject_name}</h3>
                {offering.description && offering.description !== profile.description && <p className="preserve-lines">{offering.description}</p>}
              </li>
            ))}
          </ul>
          <Link className="tutor-calendar-link" to={`/tutors/${encodeURIComponent(id)}/calendar${search ? `?${search}` : ''}`}><Icon name="calendar" />Open availability calendar</Link>
        </section>

        <FreeTimes
          tutorId={profile.id}
          headingRef={freeTimesHeading}
          selected={chosen}
          reloadKey={freeTimesVersion}
          onSelect={(slot) => {
            setBooked(null);
            setUnavailable(false);
            setChosen(slot);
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

        <aside className="tutor-request-panel" aria-label="Session request">
          {booked && (
            <div ref={bookedRef} tabIndex={-1}>
              <Alert kind="success" title="Request sent">
                <p>Awaiting tutor confirmation for your {booked.subject_name} session with {profile.name}. Follow it in <Link to="/sessions">My sessions</Link>.</p>
              </Alert>
            </div>
          )}
          {!chosen && !booked && (
            <>
              <h2><Icon name="calendar" />Session details</h2>
              <dl className="request-facts">
                <div><dt><Icon name="people" />Tutor</dt><dd>{profile.name}</dd></div>
                {searchedSubject && offerings[0]?.subject_id === searchedSubject && <div><dt><Icon name="book" />Subject</dt><dd>{offerings[0].subject_name}</dd></div>}
              </dl>
              <p className="request-guidance"><Icon name="clock" />Choose an available time to review your request.</p>
            </>
          )}
          {chosen && (
            <BookingForm
              presentation="panel"
              tutorName={profile.name}
              offerings={profile.offerings}
              window={chosen}
              selection={selection}
              unavailable={unavailable}
              subjectId={searchedSubject}
              onConflict={() => setFreeTimesVersion((n) => n + 1)}
              onCancel={() => {
                freeTimesHeading.current?.focus();
              }}
              onBooked={(session) => {
                setChosen(null);
                setBooked(session);
                setFreeTimesVersion((n) => n + 1);
              }}
            />
          )}
        </aside>
      </div>
    </section>
  );
}
