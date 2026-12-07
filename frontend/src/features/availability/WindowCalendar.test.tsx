import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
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
