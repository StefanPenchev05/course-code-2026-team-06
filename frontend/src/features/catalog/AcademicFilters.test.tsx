import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockApi } from '../../test/mockApi';
import { AcademicFilters } from './AcademicFilters';
import { useAcademicSelection } from './useAcademicSelection';

const shared = { id: 's1', name: 'Research methods', code: 'RM-101' };
const advanced = { id: 's2', name: 'Research methods', code: 'RM-201' };
const arts = { id: 'arts', faculty_id: 'a', level: 'BACHELOR', name: 'Art history' };
const design = { id: 'design', faculty_id: 'a', level: 'MASTER', name: 'Design' };
const maths = { id: 'maths', faculty_id: 'b', level: 'BACHELOR', name: 'Mathematics' };
const page = (data: unknown[], more = false) => json(200, { data, pagination: { has_more: more } });
const routes = {
  'GET /api/v1/faculties': () =>
    json(200, {
      data: [
        { id: 'a', name: 'Humanities' },
        { id: 'b', name: 'Science' },
      ],
    }),
  'GET /api/v1/faculties/a/programs': () => json(200, { data: [arts, design] }),
  'GET /api/v1/faculties/b/programs': () => json(200, { data: [maths] }),
  'GET /api/v1/programs/arts/subjects': () => page([shared, advanced]),
  'GET /api/v1/programs/design/subjects': () => page([advanced]),
  'GET /api/v1/programs/maths/subjects': () => page([shared]),
  'GET /api/v1/subjects/s1': () => json(200, { data: shared }),
};
function Panel({ faculty }: { faculty?: string }) {
  const selection = useAcademicSelection(faculty);
  return <AcademicFilters selection={selection} facultyLocked={faculty !== undefined} />;
}
function open(search = '', faculty?: string) {
  const router = createMemoryRouter([{ path: '/', element: <Panel faculty={faculty} /> }], {
    initialEntries: ['/' + search],
  });
  render(<RouterProvider router={router} />);
  return router;
}
function delayed() {
  let finish!: (value: Response) => void;
  const response = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  return { response, finish };
}
afterEach(() => vi.unstubAllGlobals());

describe('academic dependencies', () => {
  it('discards late faculty programs after the user picks a different faculty', async () => {
    const slow = delayed();
    mockApi({ ...routes, 'GET /api/v1/faculties/a/programs': () => slow.response });
    const user = userEvent.setup();
    open();
    await screen.findByRole('option', { name: 'Humanities' });
    await user.selectOptions(screen.getByLabelText('Faculty'), 'a');
    await user.selectOptions(screen.getByLabelText('Faculty'), 'b');
    await screen.findByRole('option', { name: 'Mathematics' });
    await act(async () => slow.finish(json(200, { data: [arts] })));
    expect(screen.queryByRole('option', { name: 'Art history' })).toBeNull();
    expect(screen.getByLabelText('Subject')).toBeDisabled();
  });
  it('discards late subject pages after a program switch and resets descendants', async () => {
    const slow = delayed();
    const { calls } = mockApi({
      ...routes,
      'GET /api/v1/programs/arts/subjects': async () => (await slow.response).clone(),
    });
    const user = userEvent.setup();
    const router = open('?faculty_id=a&program_id=arts');
    await waitFor(() => expect(calls.some((c) => c.url.includes('/arts/subjects'))).toBe(true));
    await user.selectOptions(screen.getByLabelText('Study program'), 'design');
    await screen.findByRole('button', { name: /RM-201/ });
    await act(async () => slow.finish(page([shared])));
    expect(screen.queryByRole('button', { name: /RM-101/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /RM-201/ }));
    expect(router.state.location.search).toContain('subject_id=s2');
    await user.selectOptions(screen.getByLabelText('Study program'), 'arts');
    expect(router.state.location.search).not.toContain('subject_id');
    await user.click(await screen.findByRole('button', { name: /RM-101/ }));
    await user.selectOptions(screen.getByLabelText('Faculty'), 'b');
    expect(router.state.location.search).toBe('?faculty_id=b');
    expect(screen.getByLabelText('Subject')).toBeDisabled();
  });
  it('retains a compatible level and shared ID, then clears the subject on an incompatible level', async () => {
    mockApi(routes);
    const router = open('?faculty_id=b&program_id=maths&subject_id=s1');
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Change subject' });
    await user.selectOptions(screen.getByLabelText('Study level'), 'BACHELOR');
    await screen.findByRole('button', { name: 'Change subject' });
    expect(router.state.location.search).toContain('subject_id=s1');
    await user.selectOptions(screen.getByLabelText('Study level'), 'MASTER');
    expect(router.state.location.search).toBe('?faculty_id=b&level=MASTER');
    expect(screen.getByLabelText('Subject')).toBeDisabled();
  });
  it.each([
    ['?faculty_id=b&program_id=arts&subject_id=s1', '?faculty_id=b'],
    ['?program_id=arts&subject_id=s1', ''],
    ['?faculty_id=a&program_id=design&subject_id=s1', '?faculty_id=a&program_id=design'],
    ['?faculty_id=unknown&level=MASTER&subject_id=s1', ''],
  ])('validates restored parents and membership before using %s', async (start, expected) => {
    const { calls } = mockApi(routes);
    const router = open(start);
    await waitFor(() => expect(router.state.location.search).toBe(expected));
    expect(screen.queryByRole('button', { name: 'Change subject' })).toBeNull();
    if (!expected.includes('program_id')) expect(calls.some((c) => c.url.includes('/subjects'))).toBe(false);
  });
  it('uses the coordinator faculty even when the link includes a foreign faculty, level and mode', async () => {
    const { calls } = mockApi(routes);
    const router = open('?mode=direct&faculty_id=b&program_id=maths&subject_id=s1&level=MASTER', 'a');
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.queryByLabelText('Faculty')).toBeNull();
    expect(calls.some((c) => c.url.includes('/b/programs') || c.url.includes('/subjects'))).toBe(false);
  });
  it.each(['program', 'direct'])(
    'paginates %s search and selects the right ID for identical subject names',
    async (mode) => {
      const route = mode === 'program' ? 'GET /api/v1/programs/arts/subjects' : 'GET /api/v1/subjects';
      const { calls } = mockApi({
        ...routes,
        [route]: ({ url }) =>
          new URL(url, 'http://x').searchParams.get('offset') === '1' ? page([advanced]) : page([shared], true),
      });
      const router = open(mode === 'program' ? '?faculty_id=a&program_id=arts' : '?mode=direct');
      const user = userEvent.setup();
      if (mode === 'direct') await user.type(await screen.findByLabelText('Subject'), 'RM');
      await user.click(await screen.findByRole('button', { name: 'Show more subjects' }));
      await user.click(await screen.findByRole('button', { name: /RM-201/ }));
      expect(router.state.location.search).toContain('subject_id=s2');
      expect(calls.filter((c) => c.url.startsWith(route.slice(4) + '?')).at(-1)?.url).toContain('offset=1');
    },
  );
  it('offers retry for a failed dependency and shows a distinct empty state on success', async () => {
    let fail = true;
    mockApi({
      ...routes,
      'GET /api/v1/faculties/a/programs': () =>
        fail ? json(500, { error: 'internal error' }) : json(200, { data: [] }),
    });
    open('?faculty_id=a');
    await screen.findByRole('alert');
    expect(screen.queryByText(/No programs match/)).toBeNull();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText(/No programs match/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

function OwnProgramPanel() {
  const selection = useAcademicSelection();
  return <AcademicFilters selection={selection} sharedWith="maths" />;
}

describe('a student browsing other programs (D03)', () => {
  it('asks only for subjects shared with the own program and explains an empty list', async () => {
    const { calls } = mockApi({
      ...routes,
      'GET /api/v1/programs/design/subjects': () => page([]),
      'GET /api/v1/subjects': () => page([shared]),
    });
    const router = createMemoryRouter([{ path: '/', element: <OwnProgramPanel /> }], {
      initialEntries: ['/?faculty_id=a&program_id=design'],
    });
    render(<RouterProvider router={router} />);
    const user = userEvent.setup();
    expect(await screen.findByText(/no subjects in common with your study program/)).toBeInTheDocument();
    expect(calls.some((c) => c.url.startsWith('/api/v1/programs/design/subjects?') && c.url.includes('shared_with=maths'))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Search by subject' }));
    await user.type(await screen.findByLabelText('Subject'), 'RM');
    await screen.findByRole('button', { name: /RM-101/ });
    expect(calls.some((c) => c.url.startsWith('/api/v1/subjects?') && c.url.includes('shared_with=maths'))).toBe(true);
  });
});
