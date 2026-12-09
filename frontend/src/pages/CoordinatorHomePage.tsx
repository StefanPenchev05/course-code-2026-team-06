import { Icon } from '../shared/ui';
import { Link } from 'react-router';
import { FacultyOverview } from '../features/coordinatorMonitoring';
import { coordinatorSections } from './coordinatorNavigation';

/** /coordinator (#35): faculty tutoring totals and the coordinator's tools. */
export function CoordinatorHomePage() {
  return (
    <section className="page coord-overview">
      <header className="coord-page-heading">
        <h1>Coordinator</h1>
        <p>Review faculty cases and monitor tutoring activity.</p>
      </header>
      <section aria-labelledby="faculty-activity-heading" className="coord-activity">
        <h2 id="faculty-activity-heading">Faculty tutoring activity</h2>
        <FacultyOverview />
      </section>
      <div className="coord-tool-groups">
        {coordinatorSections.map((section) => (
          <section aria-label={section.title} className="coord-tool-group" key={section.title}>
            <h2>{section.title}</h2>
            <ul>
              {section.links.map((link) => {
                const descriptionId = `destination-${link.to.split('/').at(-1)}`;
                return (
                  <li key={link.to}>
                    <Link to={link.to} aria-describedby={descriptionId}>
                      <Icon name={link.icon} />{link.label}
                      <span aria-hidden="true" className="coord-tool-group__arrow">›</span>
                    </Link>
                    <p className="coord-tool-group__description" id={descriptionId}>{link.description}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

    </section>
  );
}
