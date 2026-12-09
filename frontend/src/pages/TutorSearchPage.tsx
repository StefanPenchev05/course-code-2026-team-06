import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { catalogApi, SubjectSearch, type Faculty, type Subject } from '../features/catalog';
import { TutorResults } from '../features/tutors/TutorResults';
import type { TutorSearchFilters } from '../features/tutors/types';
import { Button, Icon, ResponsiveDetails, SelectField } from '../shared/ui';

import '../features/tutors/discovery.css';

/**
 * Find a tutor (#29): choose a subject, optionally narrow by the tutor's
 * faculty and degree level. Filters live in the URL, so the back button and
 * shared links keep them.
 */
export function TutorSearchPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const query = params.get('q') ?? '';
  const subjectId = params.get('subject_id') ?? '';
  const facultyId = params.get('faculty_id') ?? '';
  const level = params.get('level') ?? '';
  const preferredTime = params.get('when') ?? undefined;

  // The chosen subject's name. After a reload only its ID is in the URL, so look it up.
  const [subject, setSubject] = useState<Subject | null>(null);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const resultsHeading = useRef<HTMLDivElement>(null);
  const focusResults = useRef(state?.focusResults === true);

  useEffect(() => {
    if (!subjectId || !focusResults.current) return;
    focusResults.current = false;
    resultsHeading.current?.focus();
  }, [subjectId]);

  useEffect(() => {
    if (!subjectId || subject?.id === subjectId) return;
    const controller = new AbortController();
    catalogApi.subject(subjectId, controller.signal).then(setSubject, () => {
      // Unknown or removed subject: drop it from the URL and let the student search again.
      if (!controller.signal.aborted) setParams({}, { replace: true });
    });
    return () => controller.abort();
  }, [subjectId, subject?.id, setParams]);

  useEffect(() => {
    const controller = new AbortController();
    // The faculty filter is optional; if the list can't load, the filter is just left out.
    catalogApi.faculties(controller.signal).then(setFaculties, () => undefined);
    return () => controller.abort();
  }, []);

  function setFilter(name: 'faculty_id' | 'level', value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  function chooseSubject(chosen: Subject | null, text?: string) {
    setSubject(chosen);
    const next = new URLSearchParams(params);
    if (chosen) {
      if (text) next.set('q', text);
      else next.delete('q');
      focusResults.current = true;
      next.set('subject_id', chosen.id);
    } else {
      next.delete('subject_id');
    }
    setParams(next);
  }

  const shownSubject = subject?.id === subjectId ? subject : null;
  const filters: TutorSearchFilters | null = subjectId
    ? {
        subject_id: subjectId,
        ...(facultyId ? { faculty_id: facultyId } : {}),
        ...(level === 'BACHELOR' || level === 'MASTER' ? { level } : {}),
      }
    : null;

  return (
    <section className="page discovery">
      <header className="page-heading">
        <h1>Find a tutor</h1>
        <p>Search for tutors by course and explore their availability to request a session.</p>
      </header>

      {!subjectId ? (
        <SubjectSearch key={query} initialQuery={query} selected={null} onSelect={chooseSubject} programId={user?.program_id}
          renderPicker={(field, choices) => (
            <div className="discovery-layout">
              <section className="discovery-filter-panel">
                <h2><Icon name="filters" />Search &amp; filters</h2>
                {field}
              </section>
              <section className="discovery-result-panel course-directory">
                <h2>Which course do you need help with?</h2>
                {choices}
              </section>
            </div>
          )} />
      ) : (
        <div className="discovery-layout">
          <aside className="discovery-filter-panel" aria-label="Search and filters">
            <h2><Icon name="filters" />Search &amp; filters</h2>
            <SubjectSearch key={query} initialQuery={query} selected={shownSubject} onSelect={chooseSubject} programId={user?.program_id} />
            <ResponsiveDetails className="discovery__options" expandAt="58rem" summary="Academic filters">
              {faculties.length > 0 && (
                <SelectField label="Tutor's faculty" name="faculty_id" value={facultyId} onChange={(event) => setFilter('faculty_id', event.target.value)}>
                  <option value="">Any faculty</option>
                  {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
                </SelectField>
              )}
              <SelectField label="Tutor's degree" name="level" value={level} onChange={(event) => setFilter('level', event.target.value)}>
                <option value="">Bachelor or master</option>
                <option value="BACHELOR">Bachelor</option>
                <option value="MASTER">Master</option>
              </SelectField>
              {(level || facultyId) && <Button variant="link" onClick={() => {
                const next = new URLSearchParams(params);
                next.delete('level');
                next.delete('faculty_id');
                setParams(next, { replace: true });
              }}>Clear filters</Button>}
            </ResponsiveDetails>
          </aside>
          <div className="discovery-result-panel" ref={resultsHeading} tabIndex={-1} role="region" aria-label="Tutor results">
            {filters && <TutorResults key={JSON.stringify(filters)} filters={filters} subject={shownSubject} preferredTime={preferredTime} />}
          </div>
        </div>
      )}
    </section>
  );
}
