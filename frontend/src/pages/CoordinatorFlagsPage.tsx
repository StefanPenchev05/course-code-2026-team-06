import { Heading } from '../shared/components/Workspace';
import { FlaggedList } from '../features/accountDiscipline';
import { usePolicy } from '../shared/policy';

/** /coordinator/flags (#56): accounts flagged for your faculty after repeated violations. */
export function CoordinatorFlagsPage() {
  const flagAt = usePolicy().policy?.attendance.flag_violations;
  return (
    <section className="page records">
      <Heading title="Flagged accounts">
        A flag means {flagAt === undefined ? 'repeated violations' : `${flagAt} violations`} in one semester. A flag
        never suspends anyone.
      </Heading>
      <FlaggedList />
    </section>
  );
}
