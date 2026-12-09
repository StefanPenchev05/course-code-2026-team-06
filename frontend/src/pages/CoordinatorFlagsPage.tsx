import { FlaggedList } from '../features/accountDiscipline';
import { usePolicy } from '../shared/policy';

/** /coordinator/flags (#56): accounts flagged for your faculty after repeated violations. */
export function CoordinatorFlagsPage() {
  const flagAt = usePolicy().policy?.attendance.flag_violations;
  return (
    <section className="page coord-page">
      <header className="coord-page-heading">
        <h1>Flagged accounts</h1>
        <p>
          An account is flagged for its home faculty after {flagAt === undefined ? 'repeated violations' : `${flagAt} violations`} in
          the same semester: confirmed no-shows or late cancellations. A flag never suspends anyone. Open an account to see its
          history and, if needed, suspend it.
        </p>
      </header>
      <FlaggedList />
    </section>
  );
}
