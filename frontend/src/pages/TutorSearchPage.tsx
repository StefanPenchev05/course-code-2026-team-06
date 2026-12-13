import { Heading } from '../shared/components/Workspace';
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
      <Heading category="Subjects" title="Find a tutor">Browse a program or search by subject across faculties.</Heading>
      <AcademicFilters selection={selection} />
      {filters && <TutorResults key={JSON.stringify(filters)} filters={filters} onClear={selection.reset} />}
    </section>
  );
}
