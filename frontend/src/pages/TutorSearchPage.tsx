import { useAuth } from '../features/auth/AuthContext';
import { AcademicFilters } from '../features/catalog/AcademicFilters';
import { useAcademicSelection } from '../features/catalog/useAcademicSelection';
import { TutorResults } from '../features/tutors/TutorResults';

export function TutorSearchPage() {
  const { user } = useAuth();
  const selection = useAcademicSelection();
  // D03: a student can only book subjects of their own study program, so every
  // subject list here keeps only those; other programs then show the shared ones.
  const ownProgram = user?.program_id || undefined;
  const filters =
    selection.subject && (selection.direct || selection.program)
      ? {
          subject_id: selection.subject.id,
          ...(!selection.direct && selection.program
            ? { faculty_id: selection.facultyId, program_id: selection.program.id, level: selection.level }
            : {}),
        }
      : null;
  return (
    <section className="page discovery-page">
      <header className="discovery-intro">
        <div>
          <h1>Find a tutor</h1>
          <p>
            Choose a faculty and program, or search for a subject across faculties.
            {ownProgram && ' Only subjects that are also part of your study program are offered.'}
          </p>
        </div>
      </header>
      <AcademicFilters selection={selection} sharedWith={ownProgram} />
      {filters && <TutorResults key={JSON.stringify(filters)} filters={filters} onClear={selection.reset} />}
    </section>
  );
}
