import { AcademicFilters } from '../features/catalog/AcademicFilters';
import { useAcademicSelection } from '../features/catalog/useAcademicSelection';
import { TutorResults } from '../features/tutors/TutorResults';

export function TutorSearchPage() {
  const selection = useAcademicSelection();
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
            Browse tutors by their faculty and study program, or search across faculties for a subject in your program.
          </p>
        </div>
        <img src="/study.webp" alt="" width="210" height="120" />
      </header>
      <AcademicFilters selection={selection} />
      {filters && <TutorResults key={JSON.stringify(filters)} filters={filters} />}
    </section>
  );
}
