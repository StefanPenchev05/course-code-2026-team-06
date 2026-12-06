import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockApi } from '../../test/mockApi';
import { testPolicy } from '../../test/policy';
import { PolicyGate } from './PolicyGate';
import { setPolicyCache } from './usePolicy';

// Component tests with a mocked API (test double, not integration evidence; see src/test/mockApi.ts).
// D19: pages wait for the business rules from GET /public/policy, ask once and can retry.

const POLICY = 'GET /api/v1/public/policy';

afterEach(() => vi.unstubAllGlobals());

function Lengths() {
  return (
    <PolicyGate>{(policy) => <p>Lengths: {policy.booking.session_minutes.join(', ')}</p>}</PolicyGate>
  );
}

describe('PolicyGate', () => {
  it('waits for the rules and asks the server only once', async () => {
    setPolicyCache(null);
    const { calls } = mockApi({});
    render(
      <>
        <Lengths />
        <Lengths />
      </>,
    );
    expect(screen.getAllByText('Loading the rules…')).toHaveLength(2);
    expect(await screen.findAllByText('Lengths: 60, 90, 120')).toHaveLength(2);
    expect(calls.filter((call) => call.url.startsWith('/api/v1/public/policy'))).toHaveLength(1);
  });

  it('shows the rules at once when they are already loaded', () => {
    const { calls } = mockApi({});
    render(<Lengths />);
    expect(screen.getByText('Lengths: 60, 90, 120')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('explains a failure and loads the rules on retry', async () => {
    setPolicyCache(null);
    let answer = json(503, { error: 'unavailable' });
    mockApi({ [POLICY]: () => answer });
    render(<Lengths />);
    expect(await screen.findByText('The booking and rating rules could not be loaded')).toBeInTheDocument();
    answer = json(200, { data: { ...testPolicy, booking: { ...testPolicy.booking, session_minutes: [45] } } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Lengths: 45')).toBeInTheDocument();
  });

  it('refuses incomplete rules instead of guessing', async () => {
    setPolicyCache(null);
    mockApi({ [POLICY]: () => json(200, { data: { booking: testPolicy.booking } }) });
    render(<Lengths />);
    expect(await screen.findByText('The booking and rating rules could not be loaded')).toBeInTheDocument();
  });
});
