import type { ReactNode } from 'react';
import { Alert, Button, Spinner } from '../ui';
import type { Policy } from './types';
import { usePolicy } from './usePolicy';

/**
 * Renders its children only with the business rules loaded (D19), so a form
 * never offers a length, time or grade the server would refuse.
 */
export function PolicyGate({ children }: { children: (policy: Policy) => ReactNode }) {
  const { policy, failed, retry } = usePolicy();
  if (policy) return <>{children(policy)}</>;
  if (failed) {
    return (
      <Alert
        title="The booking and rating rules could not be loaded"
        action={
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        }
      >
        Check your connection and try again.
      </Alert>
    );
  }
  return <Spinner label="Loading the rules…" />;
}
