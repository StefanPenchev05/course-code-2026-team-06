import type { ReactNode } from 'react';
import { NavLink } from 'react-router';

export function Heading({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="heading">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function TeachingNav() {
  return (
    <nav className="section-links" aria-label="Teaching tools">
      <NavLink to="/tutor" end>
        Sessions
      </NavLink>
      <NavLink to="/tutor/availability">Availability</NavLink>
      <NavLink to="/tutor/subjects">Subjects</NavLink>
      <NavLink to="/tutor/activity">Activity</NavLink>
    </nav>
  );
}
