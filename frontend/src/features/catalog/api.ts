import { api, type Page } from '../../shared/api/client';
import type { DataList, DegreeLevel, Faculty, Program, Subject } from './types';

// The /public/... endpoints work without logging in; they exist for the
// registration form (docs/modules/catalog.md). Logged-in screens use the others.
export const catalogApi = {
  publicFaculties: (signal?: AbortSignal) =>
    api.get<DataList<Faculty>>('/public/faculties', { signal }).then((result) => result.data),
  publicPrograms: (facultyId: string, signal?: AbortSignal) =>
    api
      .get<DataList<Program>>(`/public/faculties/${encodeURIComponent(facultyId)}/programs`, { signal })
      .then((result) => result.data),

  program: (id: string, signal: AbortSignal) =>
    api
      .get<{ data: Program & { faculty: Faculty } }>(`/programs/${encodeURIComponent(id)}`, { signal })
      .then((result) => result.data),
  faculties: (signal?: AbortSignal) =>
    api.get<DataList<Faculty>>('/faculties', { signal }).then((result) => result.data),
  programs: (facultyId: string, level: DegreeLevel | undefined, signal: AbortSignal) =>
    api
      .get<DataList<Program>>(`/faculties/${encodeURIComponent(facultyId)}/programs`, { query: { level }, signal })
      .then((result) => result.data),
  /**
   * Search all subjects by code or name (q: at most 100 characters). With sharedWith,
   * only subjects that also belong to that program (a student's own program, D03).
   */
  searchSubjects: (q: string, signal?: AbortSignal, offset = 0, sharedWith?: string) =>
    api.get<Page<Subject>>('/subjects', { query: { q, limit: 10, offset, shared_with: sharedWith }, signal }),
  /** Subjects of one program, optionally filtered by code or name. Empty q lists them all. sharedWith as above. */
  programSubjects: (programId: string, q: string, offset = 0, signal?: AbortSignal, sharedWith?: string) =>
    api.get<Page<Subject>>(`/programs/${encodeURIComponent(programId)}/subjects`, {
      query: { q, limit: 25, offset, shared_with: sharedWith },
      signal,
    }),
  subject: (id: string, signal?: AbortSignal) =>
    api.get<{ data: Subject }>(`/subjects/${encodeURIComponent(id)}`, { signal }).then((result) => result.data),
};
