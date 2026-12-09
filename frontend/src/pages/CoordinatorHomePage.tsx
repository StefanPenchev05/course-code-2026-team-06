import { Link } from 'react-router';
import { FacultyOverview } from '../features/coordinatorMonitoring';
import { coordinatorSections } from './coordinatorNavigation';

/** /coordinator (#35): faculty tutoring totals and the coordinator's tools. */
export function CoordinatorHomePage() {
  return (
    <section className="page coord-overview">
      <header className="coord-page-heading">
        <h1>Coordinator</h1>
      </header>
      <div className="coord-tool-groups">
        {coordinatorSections.map((section) => (
          <section aria-label={section.title} className="coord-tool-group" key={section.title}>
            <h2>{section.title}</h2>
            <ul>
              {section.links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} aria-label={link.label}>
                    <span>
                      <strong>{link.label}</strong>
                      <span className="coord-tool-group__description">{link.description}</span>
                    </span>
                    <span aria-hidden="true" className="coord-tool-group__arrow">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section aria-labelledby="faculty-activity-heading" className="coord-activity">
        <h2 id="faculty-activity-heading">Faculty tutoring activity</h2>
        <FacultyOverview />
      </section>
    </section>
  );
}
