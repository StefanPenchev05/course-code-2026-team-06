import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { mockApi, json } from '../../test/mockApi';
import { TeachingSubjects } from './TeachingSubjects';

afterEach(() => vi.unstubAllGlobals());

it('uses the owner profile and preserves inactive offerings when retrying a failed read', async () => {
  let failed = true;
  const { calls } = mockApi({
    'GET /api/v1/tutors/me': () =>
      failed
        ? json(503)
        : json(200, {
            data: {
              offerings: [
                { id: 'one', subject_name: 'Algebra', description: 'Matrix methods', active: true },
                { id: 'two', subject_name: 'Analysis', description: 'Limits', active: false },
              ],
            },
          }),
  });
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <TeachingSubjects />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load");
  failed = false;
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  const items = await screen.findAllByRole('listitem');
  expect(within(items[0]).getByText('Active')).toBeVisible();
  expect(within(items[1]).getByText('Inactive')).toBeVisible();
  expect(calls.map(({ method, url }) => [method, url])).toEqual([
    ['GET', '/api/v1/tutors/me'],
    ['GET', '/api/v1/tutors/me'],
  ]);
});
