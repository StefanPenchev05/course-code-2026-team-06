import { api, buildUrl, type Page } from '../../shared/api/client';
import { sponsorNames } from './rules';
import type { SponsorReport, SponsorReportOptions } from './types';

const PAGE_SIZE = 25;
const BASE = '/coordinator/sponsor-reports';

/** Sponsor reports of the coordinator's faculty (FR21). The server picks the faculty and checks every rule. */
export const sponsorReportsApi = {
  /** Newest first; every coordinator of the faculty sees all of them. */
  list: (offset: number, signal?: AbortSignal) => api.get<Page<SponsorReport>>(BASE, { query: { limit: PAGE_SIZE, offset }, signal }),

  /** All sponsors, active first, and the semesters that ended at least the policy's report delay ago. */
  options: (signal?: AbortSignal) => api.get<{ data: SponsorReportOptions }>(`${BASE}/options`, { signal }).then((response) => response.data),

  /** 409 if this sponsor already has a report for the semester; 422 if the semester cannot be reported yet. */
  create: (sponsorId: string, semesterId: string) =>
    api.post<{ data: SponsorReport }>(BASE, { sponsor_id: sponsorId, semester_id: semesterId }).then((response) => response.data),

  /** A same-origin link: the browser sends the session cookie and saves the CSV file. */
  exportUrl: (id: string) => buildUrl(`${BASE}/${encodeURIComponent(id)}/export`),
};

/** Public list of active sponsors (FR22); no sign-in needed. */
export const sponsorsApi = {
  names: (signal?: AbortSignal) => api.get<{ data?: unknown } | undefined>('/public/sponsors', { signal }).then((response) => sponsorNames(response?.data)),
};
