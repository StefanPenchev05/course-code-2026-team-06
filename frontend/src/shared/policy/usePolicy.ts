import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { parsePolicy } from './rules';
import type { Policy } from './types';

// One copy per page load: the rules are the same for every user and change
// only with a new release, so the browser asks once and every page reuses it.
let cached: Policy | null = null;
let pending: Promise<Policy> | null = null;

/** Loads the policy once; a failed attempt is forgotten so the next call asks again. */
export function loadPolicy(): Promise<Policy> {
  if (cached) return Promise.resolve(cached);
  pending ??= api
    .get<{ data?: unknown } | undefined>('/public/policy')
    .then((response) => {
      cached = parsePolicy(response?.data);
      return cached;
    })
    .catch((error: unknown) => {
      // A failed request or incomplete rules: the next caller asks again.
      pending = null;
      throw error;
    });
  return pending;
}

/** Fills the copy without asking the server. Used by the test setup. */
export function setPolicyCache(policy: Policy | null): void {
  cached = policy;
  pending = null;
}

export interface PolicyState {
  /** null until loaded, or after a failure. */
  policy: Policy | null;
  failed: boolean;
  retry: () => void;
}

/** The business-rule numbers from the server (D19). Renders at once when they are already loaded. */
export function usePolicy(): PolicyState {
  const [state, setState] = useState<{ policy: Policy | null; failed: boolean }>(() => ({ policy: cached, failed: false }));
  const [preloaded] = useState(() => cached !== null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Already loaded when this component appeared: the state holds it.
    if (preloaded && attempt === 0) return;
    let active = true;
    loadPolicy().then(
      (policy) => {
        if (active) setState({ policy, failed: false });
      },
      () => {
        if (active) setState({ policy: null, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [preloaded, attempt]);

  const retry = useCallback(() => {
    setState({ policy: null, failed: false });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
