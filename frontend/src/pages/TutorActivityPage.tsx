import { TeachingNavigation } from '../app/WorkspaceNavigation';
import { ActivityOverview } from '../features/feedback';
import '../styles/teaching.css';

/** My activity (#34): teaching totals, upcoming confirmed sessions and feedback from students. */
export function TutorActivityPage() {
  return (
    <section className="page teaching-page">
      <header className="teaching-page__header">
        <div>
          <h1>My activity</h1>
        </div>
      </header>
      <TeachingNavigation />
      <ActivityOverview />
    </section>
  );
}
