import { useRef, useState, type MouseEvent } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Icon } from '../shared/ui';
import { coordinatorSections } from './coordinatorNavigation';
import '../coordinator.css';

export function CoordinatorNavigation() {
  const [expanded, setExpanded] = useState(false);
  const location = useLocation();
  const toggle = useRef<HTMLButtonElement>(null);

  function closeAfterNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (!expanded || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    toggle.current?.focus();
    setExpanded(false);
  }

  return (
    <aside className="coord-navigation">
      <button
        ref={toggle}
        type="button"
        className="coord-navigation__toggle"
        aria-expanded={expanded}
        aria-controls="coordinator-nav"
        onClick={() => setExpanded((open) => !open)}
      >
        Faculty workspace <span aria-hidden="true">{expanded ? '−' : '+'}</span>
      </button>
      <nav id="coordinator-nav" aria-label="Faculty workspace" data-expanded={expanded}>
        <NavLink to="/coordinator" end onClick={closeAfterNavigation}>
          Overview
        </NavLink>
        {coordinatorSections.map((section) => (
          <div className="coord-navigation__group" key={section.title}>
            <p>{section.title}</p>
            <ul>
              {section.links.map((link) => (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    className={link.to === '/coordinator/flags' && location.pathname.startsWith('/coordinator/users/') ? 'coord-navigation__parent' : undefined}
                    onClick={closeAfterNavigation}
                  >
                    <Icon name={link.icon} />{link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function CoordinatorWorkspace() {
  return (
    <div className="coord-workspace">
      <div className="coord-workspace__content">
        <Outlet />
      </div>
    </div>
  );
}
