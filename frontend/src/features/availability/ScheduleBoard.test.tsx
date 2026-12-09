import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ScheduleBoard, type CalendarEvent } from './ScheduleBoard';

const published: CalendarEvent = {
  target: 'published',
  starts_at: '2026-12-10T08:00:00Z',
  ends_at: '2026-12-10T11:00:00Z',
  label: 'Weekly time',
  detail: 'Online',
  category: 'available',
};
const request: CalendarEvent = {
  ...published,
  target: 'request',
  starts_at: '2026-12-10T09:00:00Z',
  ends_at: '2026-12-10T09:30:00Z',
  label: 'Requested',
  category: 'requested',
};
it('places overlapping authorized entries in separate lanes and opens the correct detail', () => {
  render(
    <>
      <ScheduleBoard timeZone="Europe/Luxembourg" events={[published, request]} />
      <div id="request" tabIndex={-1}>
        Request details
      </div>
    </>,
  );
  fireEvent.change(screen.getByLabelText('Calendar view'), { target: { value: 'week' } });
  const free = screen.getByRole('button', { name: /^Weekly time/ });
  const reserved = screen.getByRole('button', { name: /^Requested/ });
  expect(free).toHaveStyle({ width: '50%', height: '100%' });
  expect(reserved.style.left).toBe('50%');
  expect(parseFloat(reserved.style.top)).toBeCloseTo(100 / 3);
  expect(parseFloat(reserved.style.height)).toBeCloseTo(100 / 6);
  fireEvent.click(reserved);
  expect(screen.getByText('Request details')).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Next period' }));
  expect(screen.queryByRole('button', { name: /^Requested/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Previous period' }));
  expect(screen.getByRole('button', { name: /^Requested/ })).toBeVisible();
});
it('shows both portions of an overnight interval and uses offset-labelled entries on a clock change', () => {
  const overnight = { ...published, starts_at: '2026-10-24T21:30:00Z', ends_at: '2026-10-25T02:30:00Z' };
  render(<ScheduleBoard timeZone="Europe/Luxembourg" events={[overnight]} />);
  fireEvent.change(screen.getByLabelText('Calendar view'), { target: { value: 'week' } });
  const blocks = screen.getAllByRole('button', { name: /^Weekly time/ });
  expect(blocks).toHaveLength(2);
  expect(blocks[1].closest('.offset-day')).toBeTruthy();
  const format = new Intl.DateTimeFormat(undefined, {
    timeZone: 'Europe/Luxembourg',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  expect(blocks[1].title).toContain(
    format.format(new Date(overnight.starts_at)) + ' – ' + format.format(new Date(overnight.ends_at)),
  );
});

it('opens on a single day on a phone and offers keyboard-operable week and date controls', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  try {
    render(<ScheduleBoard timeZone="Europe/Luxembourg" events={[published, request]} />);
    const view = screen.getByLabelText('Calendar view');
    expect(view).toHaveValue('day');
    fireEvent.change(view, { target: { value: 'week' } });
    const thursday = screen.getByRole('button', { pressed: true });
    expect(thursday).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(thursday);
    expect(view).toHaveValue('day');
    expect(screen.getByLabelText('Calendar date')).toHaveValue('2026-12-10');
    fireEvent.click(screen.getByRole('button', { name: 'Next period' }));
    expect(screen.getByLabelText('Calendar date')).toHaveValue('2026-12-11');
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByLabelText('Calendar date')).toHaveValue(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Luxembourg',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date()),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
