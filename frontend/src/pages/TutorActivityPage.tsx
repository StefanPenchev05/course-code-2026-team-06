import { TeachingNav } from '../shared/components/Workspace';
import { ActivityOverview } from '../features/feedback';

export function TutorActivityPage() {
  return (
    <section className="page activity">
      <h1>My activity</h1>
      <TeachingNav />
      <ActivityOverview />
    </section>
  );
}
