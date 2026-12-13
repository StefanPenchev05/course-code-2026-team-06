import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';
import { ProgramPanel, SubjectSearch } from '../features/catalog';
import { AcademicFilters } from '../features/catalog/AcademicFilters';
import { useAcademicSelection } from '../features/catalog/useAcademicSelection';
import { TutorResults } from '../features/tutors/TutorResults';
import { Button } from '../shared/ui';

export function TutorSearchPage() {
  const { user } = useAuth();
  const program = user?.program_id || undefined;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  if (program && !params.size)
    return (
      <section className="page catalog">
        <h1>Find a tutor</h1>
        <div className="catalog-columns">
          <section className="subjects panel">
            <h2>Choose a subject</h2>
            <SubjectSearch
              selected={null}
              programId={program}
              onSelect={(subject) => {
                if (subject) navigate('/tutors?subject_id=' + encodeURIComponent(subject.id));
              }}
            />
          </section>
          <ProgramPanel id={program} onBrowse={() => navigate('/tutors?mode=browse')} />
        </div>
      </section>
    );
  return <CatalogSearch ownProgram={program} />;
}

function CatalogSearch({ ownProgram }: { ownProgram?: string }) {
  const navigate = useNavigate();
  const selection = useAcademicSelection();
  const { subject, program, direct } = selection;
  if (subject && (direct || program)) {
    const filters = {
      subject_id: subject.id,
      ...(!direct && program
        ? { faculty_id: selection.facultyId, program_id: program.id, level: selection.level }
        : {}),
    };
    return (
      <section className="page results-page">
        <Button
          className="back"
          variant="link"
          onClick={() => (direct ? selection.reset() : selection.changeSubject(null))}
        >
          ← Change subject
        </Button>
        <header className="heading">
          <div>
            <h1>{subject.name}</h1>
            <p>
              {subject.code}
              {program && ' · ' + program.name}
            </p>
          </div>
        </header>
        <TutorResults key={JSON.stringify(filters)} filters={filters} onClear={selection.reset} />
      </section>
    );
  }
  return (
    <section className="page discovery-page">
      <h1>Find a tutor</h1>
      <AcademicFilters selection={selection} sharedWith={ownProgram} />
      {ownProgram && (
        <Button variant="link" onClick={() => navigate('/tutors')}>
          Back to my program
        </Button>
      )}
    </section>
  );
}
