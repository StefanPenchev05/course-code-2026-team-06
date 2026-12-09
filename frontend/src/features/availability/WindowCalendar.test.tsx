import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WindowCalendar } from './WindowCalendar';

it('keeps adjacent Luxembourg civil days selectable across the spring clock change', () => {
  const windows = ['2026-03-28T23:30:00Z', '2026-03-29T22:30:00Z'].map((starts_at) => ({
    starts_at,
    ends_at: starts_at,
  }));
  render(
    <WindowCalendar windows={windows} timeZone="Europe/Luxembourg">
      {(day) => <h3 key={day.key}>{day.key}</h3>}
    </WindowCalendar>,
  );
  fireEvent.change(screen.getByLabelText('Calendar view'), { target: { value: 'day' } });
  expect(screen.getByRole('heading')).toHaveTextContent('2026-03-29');
  fireEvent.click(screen.getByRole('button', { name: 'Later' }));
  expect(screen.getByRole('heading')).toHaveTextContent('2026-03-30');
  expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled();
});

it('takes the week view back to today in the calendar time zone and labels empty days', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-12-08T23:30:00Z'));
    const windows = ['2026-12-07', '2026-12-16'].map((day) => ({
      starts_at: day + 'T09:00:00Z',
      ends_at: day + 'T10:00:00Z',
    }));
    render(
      <WindowCalendar windows={windows} timeZone="Europe/Luxembourg">
        {(day) => <h3>{day.key}</h3>}
      </WindowCalendar>,
    );
    fireEvent.change(screen.getByLabelText('Calendar view'), { target: { value: 'week' } });
    expect(screen.getByLabelText('Calendar date')).toHaveValue('2026-12-07');
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByLabelText('Calendar date')).toHaveValue('2026-12-09');
    expect(screen.getByText('Today · Selected day').parentElement).toHaveAttribute('aria-current', 'date');
    expect(screen.getAllByText('No listed times')).toHaveLength(7);
  } finally {
    vi.useRealTimers();
  }
});
