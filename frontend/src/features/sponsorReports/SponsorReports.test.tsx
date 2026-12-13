import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { json, mockApi, verifiedStudent, type MockCall } from '../../test/mockApi';
import { AuthProvider } from '../auth/AuthProvider';

// Component tests with a mocked API (test double, not integration evidence; see src/test/mockApi.ts).
// Sponsor reports and acknowledgement (#45, FR21/FR22, D17/D18).

const FACULTY_ID = '55555555-5555-5555-5555-555555555555';
const REPORTS = '/api/v1/coordinator/sponsor-reports';
const SPONSOR = 'b1b1b1b1-0000-4000-8000-000000000001';
const SEMESTER = 'a1a1a1a1-0000-4000-8000-000000000001';
const coordinator = {
  id: '44444444-4444-4444-4444-444444444444',
  name: 'Carla Coordinator',
  email: 'carla.coordinator@uni.lu',
  roles: ['coordinator'],
  verified_student: false,
  coordinator_faculty_id: FACULTY_ID,
};

function report(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cccc0000-0000-4000-8000-000000000001',
    sponsor_name: 'Acme Foundation',
    faculty_name: 'Faculty of Science, Technology and Medicine',
    semester_name: 'Summer 2026',
    period_start: '2026-02-01',
    period_end: '2026-06-30',
    created_at: '2026-07-20T10:00:00Z',
    active_users: 12,
    sessions_held: 40,
    average_rating: 4.25,
    figures_hidden: false,
    ...overrides,
  };
}

const options = {
  sponsors: [
    { id: SPONSOR, name: 'Acme Foundation', is_active: true },
    { id: 'b2b2b2b2-0000-4000-8000-000000000002', name: 'Old Partner', is_active: false },
  ],
  semesters: [{ id: SEMESTER, name: 'Summer 2026', starts_at: '2026-01-31T23:00:00Z', ends_at: '2026-06-30T22:00:00Z' }],
};

const page = (data: unknown[]) => json(200, { data, pagination: { limit: 25, offset: 0, has_more: false } });

function mockCoordinator(routes: Record<string, (call: MockCall) => Response>) {
  return mockApi({
    'GET /api/v1/auth/me': () => json(200, coordinator),
    [`GET ${REPORTS}/options`]: () => json(200, { data: options }),
    ...routes,
  });
}

function renderAt(path: string) {
  render(
    <AuthProvider>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
    </AuthProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('Sponsor reports', () => {
  it('lists the faculty reports with their figures, hidden figures and a CSV download', async () => {
    mockCoordinator({
      [`GET ${REPORTS}`]: () =>
        page([
          report(),
          report({ id: 'cccc0000-0000-4000-8000-000000000002', sponsor_name: 'Old Partner', average_rating: null }),
          report({ id: 'cccc0000-0000-4000-8000-000000000003', semester_name: 'Winter 2025/26', active_users: null, sessions_held: null, average_rating: null, figures_hidden: true }),
        ]),
    });
    renderAt('/coordinator/sponsor-reports');

    const [first, second, third] = within(await screen.findByRole('list', { name: 'Sponsor reports' })).getAllByRole('listitem');
    expect(within(first).getByRole('heading', { name: 'Acme Foundation · Summer 2026' })).toBeInTheDocument();
    expect(within(first).getByText('Active users').nextElementSibling).toHaveTextContent('12');
    expect(within(first).getByText('Sessions held').nextElementSibling).toHaveTextContent('40');
    expect(within(first).getByText('Average rating').nextElementSibling).toHaveTextContent('4.25 / 5');
    expect(within(first).getByRole('link', { name: 'Download CSV: Acme Foundation, Summer 2026' })).toHaveAttribute(
      'href',
      `${REPORTS}/cccc0000-0000-4000-8000-000000000001/export`,
    );
    expect(within(second).getByText('Average rating').nextElementSibling).toHaveTextContent('Hidden');
    expect(within(second).getByText('Fewer than 5 ratings, so the average rating is hidden.')).toBeInTheDocument();
    expect(within(third).queryByText('Active users')).not.toBeInTheDocument();
    expect(within(third).getByText('Fewer than 5 people took part, so the figures are hidden.')).toBeInTheDocument();
    expect(first).not.toHaveTextContent(coordinator.name);
  });

  it('creates a report for the chosen sponsor and semester, then shows it', async () => {
    let stored: unknown[] = [];
    const { calls } = mockCoordinator({
      [`GET ${REPORTS}`]: () => page(stored),
      [`POST ${REPORTS}`]: () => {
        stored = [report()];
        return json(201, { data: report() });
      },
    });
    renderAt('/coordinator/sponsor-reports');
    const user = userEvent.setup();

    await userEvent.click(await screen.findByRole('button',{name:'New report'}));
    expect(await screen.findByText('Your faculty has no sponsor reports yet.')).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: 'Old Partner (no longer active)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create report' }));
    expect(screen.getByText('Choose a sponsor.')).toBeInTheDocument();
    expect(screen.getByText('Choose a semester.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await user.selectOptions(screen.getByLabelText('Sponsor'), SPONSOR);
    await user.selectOptions(screen.getByLabelText(/^Semester/), SEMESTER);
    await user.click(screen.getByRole('button', { name: 'Create report' }));

    expect(await screen.findByText(/Report created for Acme Foundation, Summer 2026\./)).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Sponsor reports' })).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toEqual([
      { method: 'POST', url: REPORTS, body: { sponsor_id: SPONSOR, semester_id: SEMESTER } },
    ]);
    expect(calls.filter((c) => c.url.startsWith(`${REPORTS}?`)).map((c) => c.url)).toEqual([
      `${REPORTS}?limit=25&offset=0`,
      `${REPORTS}?limit=25&offset=0`,
    ]);
  });

  it('explains when the sponsor already has a report for the semester (409)', async () => {
    mockCoordinator({
      [`GET ${REPORTS}`]: () => page([report()]),
      [`POST ${REPORTS}`]: () => json(409, { error: 'a report for this sponsor and semester already exists' }),
    });
    renderAt('/coordinator/sponsor-reports');
    const user = userEvent.setup();

    await userEvent.click(await screen.findByRole('button',{name:'New report'}));
    await user.selectOptions(await screen.findByLabelText('Sponsor'), SPONSOR);
    await user.selectOptions(screen.getByLabelText(/^Semester/), SEMESTER);
    await user.click(screen.getByRole('button', { name: 'Create report' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('A report for this sponsor and semester already exists.');
  });

  it('says when no semester can be reported yet', async () => {
    mockCoordinator({
      [`GET ${REPORTS}/options`]: () => json(200, { data: { sponsors: options.sponsors, semesters: [] } }),
      [`GET ${REPORTS}`]: () => page([]),
    });
    renderAt('/coordinator/sponsor-reports');

    await userEvent.click(await screen.findByRole('button',{name:'New report'}));
    expect(await screen.findByText('No semester can be reported yet. A semester can be reported 7 days after it ends.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create report' })).not.toBeInTheDocument();
  });

  it('is only for coordinators', async () => {
    const { calls } = mockApi({ 'GET /api/v1/auth/me': () => json(200, verifiedStudent) });
    renderAt('/coordinator/sponsor-reports');

    expect(await screen.findByRole('heading', { name: "You don't have access to this page" })).toBeInTheDocument();
    expect(calls.some((c) => c.url.startsWith('/api/v1/coordinator/'))).toBe(false);
  });

  it('is linked from the coordinator home page', async () => {
    mockApi({ 'GET /api/v1/auth/me': () => json(200, coordinator) });
    renderAt('/coordinator/participation');

    expect(await within(await screen.findByRole('main')).findByRole('link', { name: 'Sponsor reports' })).toHaveAttribute('href', '/coordinator/sponsor-reports');
  });
});

describe('Sponsor acknowledgement', () => {
  it('thanks the active sponsors in plain text on every page, also before signing in', async () => {
    mockApi({
      'GET /api/v1/auth/me': () => json(401, { error: 'authentication required' }),
      'GET /api/v1/public/sponsors': () => json(200, { data: [{ name: 'Acme Foundation' }, { name: 'City Bank' }] }),
    });
    renderAt('/login');

    const footer = await screen.findByRole('contentinfo');
    expect(footer).toHaveTextContent('Tutti is supported by Acme Foundation and City Bank.');
    expect(within(footer).queryByRole('link')).not.toBeInTheDocument();
    expect(within(footer).queryByRole('img')).not.toBeInTheDocument();
  });

  for (const [name, answer] of [
    ['without sponsors', () => json(200, { data: [] })],
    ['when the list cannot be loaded', () => json(500, { error: 'internal server error' })],
  ] as const) {
    it(`shows nothing ${name}`, async () => {
      const { calls } = mockApi({
        'GET /api/v1/auth/me': () => json(401, { error: 'authentication required' }),
        'GET /api/v1/public/sponsors': answer,
      });
      renderAt('/login');

      expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
      await waitFor(() => expect(calls.some((c) => c.url === '/api/v1/public/sponsors')).toBe(true));
      expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    });
  }
});
