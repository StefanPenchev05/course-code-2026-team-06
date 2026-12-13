import { Heading } from '../shared/components/Workspace';
import { ActivityOverview } from '../features/feedback';

/** My activity (#34): teaching totals, upcoming confirmed sessions and feedback from students. */
export function TutorActivityPage() {
  return (
    <section className="page activity">
      <Heading title="My activity" category="Teaching" />
      <ActivityOverview />
    </section>
  );
}
