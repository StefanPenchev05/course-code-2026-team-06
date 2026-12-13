import { useCallback } from 'react';
import { Link } from 'react-router';
import { BookOpen, ChevronRight, GraduationCap, Landmark } from 'lucide-react';
import { Button, Spinner } from '../../shared/ui';
import { catalogApi } from './api';
import { useCatalogRead } from './useCatalogRead';

export function ProgramPanel({ id, onBrowse }: { id: string; onBrowse: () => void }) {
  const read = useCallback((signal: AbortSignal) => catalogApi.program(id, signal), [id]);
  const { data, error, retry } = useCatalogRead(id, read);
  return (
    <aside className="program-panel panel">
      <GraduationCap size={30} aria-hidden />
      <h2>Your program</h2>
      {error ? (
        <Button variant="link" onClick={retry}>
          Retry program details
        </Button>
      ) : data ? (
        <>
          <strong>{data.name}</strong>
          <p className="program-faculty">
            <Landmark size={17} aria-hidden />
            {data.faculty.name}
          </p>
        </>
      ) : (
        <Spinner label="Loading program…" />
      )}
      <hr />
      <p className="shared-note">You can also find tutors in other faculties for subjects shared with your program.</p>
      <Button variant="secondary" onClick={onBrowse}>
        Browse by faculty
      </Button>
    </aside>
  );
}

export function ProgramShortcuts({ id }: { id: string }) {
  const read = useCallback((signal: AbortSignal) => catalogApi.programSubjects(id, '', 0, signal), [id]);
  const { data, error, retry } = useCatalogRead(id, read);
  return (
    <section className="program-shortcuts panel">
      <header className="row">
        <h2>Your subjects</h2>
        <Link to="/tutors">All subjects</Link>
      </header>
      {error ? (
        <Button variant="link" onClick={retry}>
          Retry loading subjects
        </Button>
      ) : !data ? (
        <Spinner label="Loading subjects…" />
      ) : !data.data.length ? (
        <p className="muted">No subjects are listed for your program yet.</p>
      ) : (
        <ul>
          {data.data.slice(0, 4).map((subject) => (
            <li key={subject.id}>
              <Link to={'/tutors?subject_id=' + encodeURIComponent(subject.id)}>
                <BookOpen size={18} aria-hidden />
                <span>
                  {subject.name}
                  <small>{subject.code}</small>
                </span>
                <ChevronRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
