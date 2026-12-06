import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';
import { setPolicyCache } from '../shared/policy';
import { testPolicy } from './policy';

// Pages read the business rules from GET /public/policy once per page load
// (D19). Tests start with them loaded, as after the first page; a test of the
// loading itself calls setPolicyCache(null) first.
beforeEach(() => setPolicyCache(testPolicy));

// Test-only shim. jsdom installs its own AbortSignal, but Request still comes
// from Node's built-in fetch (undici), which rejects jsdom's signal. React Router
// builds a Request with a signal on every navigation, so redirects (<Navigate>,
// navigate()) would crash in tests. Tests never abort a navigation, so dropping
// the signal is safe here. Browsers are not affected.
const NodeRequest = globalThis.Request;
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    const { signal: _signal, ...rest } = init ?? {};
    super(input, rest);
  }
} as typeof Request;
