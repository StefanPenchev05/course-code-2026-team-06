import { NavLink } from 'react-router';
import { Icon } from '../shared/ui';

export function ScheduleNavigation() {
  return <nav className="section-nav" aria-label="My schedule">
    <NavLink to="/calendar"><Icon name="calendar" />Calendar</NavLink>
    <NavLink to="/sessions"><Icon name="list" />Sessions</NavLink>
  </nav>;
}

export function TeachingNavigation() {
  return <nav className="section-nav" aria-label="Teaching">
    <NavLink to="/tutor" end><Icon name="report" />Requests</NavLink>
    <NavLink to="/tutor/availability"><Icon name="calendar" />My availability</NavLink>
    <NavLink to="/tutor/activity"><Icon name="chart" />My activity</NavLink>
  </nav>;
}
