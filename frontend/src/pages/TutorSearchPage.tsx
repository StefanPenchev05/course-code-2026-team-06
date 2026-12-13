import { useAuth } from '../features/auth/AuthContext';
import { Heading } from '../shared/components/Workspace';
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
      <Heading category="Subjects" title="Find a tutor">
        Browse a program or search by subject across faculties.
        {ownProgram && ' Only subjects in your program are listed.'}
      </Heading>
      <AcademicFilters selection={selection} sharedWith={ownProgram} />
      {filters && <TutorResults key={JSON.stringify(filters)} filters={filters} onClear={selection.reset} />}
    </section>
  );
}
