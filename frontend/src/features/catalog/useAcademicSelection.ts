import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ApiError } from '../../shared/api/client';
import { catalogApi } from './api';
import type { DegreeLevel, Subject } from './types';

type Snapshot<T> = { key: string; data: T } | { key: string; error: unknown };

export function useCatalogRead<T>(scope: string, read: (signal: AbortSignal) => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot<T>>();
  const key = JSON.stringify([scope, version]);
  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    read(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSnapshot({ key, data });
      },
      (error) => {
        if (!controller.signal.aborted) setSnapshot({ key, error });
      },
    );
    return () => controller.abort();
  }, [scope, key, read]);
  const current = snapshot?.key === key ? snapshot : undefined;
  return {
    data: current && 'data' in current ? current.data : undefined,
    error: current && 'error' in current ? current.error : undefined,
    retry: () => setVersion((v) => v + 1),
  };
}

// A subject detail contains no program membership. Resolve a restored link by its
// canonical code and verify the ID in the program-scoped, paginated response.
async function restoreSubject(id: string, programId: string, signal: AbortSignal) {
  try {
    const subject = await catalogApi.subject(id, signal);
    if (subject.id !== id) return null;
    if (!programId) return subject;
    let offset = 0;
    for (;;) {
      const page = await catalogApi.programSubjects(programId, subject.code, offset, signal);
      if (page.data.some((row) => row.id === id)) return subject;
      if (!page.pagination.has_more || !page.data.length) return null;
      offset += page.data.length;
    }
  } catch (error) {
    if (error instanceof ApiError && [400, 404, 422].includes(error.status)) return null;
    throw error;
  }
}

export function useAcademicSelection(fixedFaculty?: string) {
  const [params, setParams] = useSearchParams();
  const facultyParam = params.get('faculty_id') ?? '';
  const programId = params.get('program_id') ?? '';
  const subjectId = params.get('subject_id') ?? '';
  const rawLevel = fixedFaculty === undefined ? params.get('level') : null;
  const level: DegreeLevel | undefined = rawLevel === 'BACHELOR' || rawLevel === 'MASTER' ? rawLevel : undefined;
  // Subject-only links predate introduction of the two discovery modes.
  const direct =
    fixedFaculty === undefined &&
    (params.get('mode') === 'direct' ||
      (!params.has('mode') && !!subjectId && !facultyParam && !programId && !rawLevel));
  const faculties = useCatalogRead(!direct && fixedFaculty === undefined ? 'faculties' : '', catalogApi.faculties);
  const faculty = faculties.data?.find((row) => row.id === facultyParam);
  const facultyId = direct ? '' : (fixedFaculty ?? faculty?.id ?? '');
  const fetchPrograms = useCallback(
    (signal: AbortSignal) => catalogApi.programs(facultyId, level, signal),
    [facultyId, level],
  );
  const programs = useCatalogRead(facultyId ? facultyId + '|' + (level ?? '') : '', fetchPrograms);
  const program = programs.data?.find(
    (row) => row.id === programId && row.faculty_id === facultyId && (!level || row.level === level),
  );
  const scope = direct ? 'direct' : (program?.id ?? '');
  const [chosen, setChosen] = useState<{ scope: string; subject: Subject }>();
  const picked = chosen?.scope === scope && chosen.subject.id === subjectId ? chosen.subject : undefined;
  const fetchSubject = useCallback(
    (signal: AbortSignal) => restoreSubject(subjectId, direct ? '' : scope, signal),
    [subjectId, direct, scope],
  );
  const lookup = useCatalogRead(scope && subjectId && !picked ? scope + '|' + subjectId : '', fetchSubject);
  const subject = picked ?? lookup.data ?? null;

  function write(fields: Record<string, string>) {
    setParams(Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '')));
  }
  const parents = { faculty_id: fixedFaculty === undefined ? facultyId : '', level: level ?? '' };
  const reset = () => write({});
  const changeFaculty = (id: string) => write({ faculty_id: id });
  const changeLevel = (value: string) => {
    const compatible = program && (!value || program.level === value);
    write({
      ...parents,
      level: value,
      program_id: compatible ? program.id : '',
      subject_id: compatible ? subjectId : '',
    });
  };
  const changeProgram = (id: string) => write({ ...parents, program_id: id });
  const changeSubject = (value: Subject | null) => {
    if (value) setChosen({ scope, subject: value });
    write(
      direct
        ? value
          ? { subject_id: value.id }
          : { mode: 'direct' }
        : { ...parents, program_id: program?.id ?? '', subject_id: value?.id ?? '' },
    );
  };

  // Remove invalid or orphaned descendants only after the parent lookup succeeded.
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (fixedFaculty !== undefined || !['direct', 'browse'].includes(params.get('mode') ?? '')) next.delete('mode');
    if (fixedFaculty !== undefined || direct) next.delete('faculty_id');
    if (direct || !level || (!facultyId && !facultyParam)) next.delete('level');
    if (direct) next.delete('program_id');
    if (!direct && ((!facultyId && (!facultyParam || faculties.data)) || (programId && programs.data && !program))) {
      if (!facultyId) {
        next.delete('faculty_id');
        next.delete('level');
      }
      next.delete('program_id');
      next.delete('subject_id');
    }
    if ((!direct && !programId) || lookup.data === null) next.delete('subject_id');
    if (direct && !next.has('subject_id')) next.set('mode', 'direct');
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [
    params,
    setParams,
    fixedFaculty,
    direct,
    level,
    facultyId,
    facultyParam,
    faculties.data,
    programs.data,
    program,
    programId,
    lookup.data,
  ]);

  return {
    direct,
    faculties,
    faculty,
    facultyId,
    level,
    programs,
    program,
    subject,
    subjectId,
    programId,
    lookup,
    waiting: !!((programId && !program) || (subjectId && !subject)),
    reset,
    changeFaculty,
    changeLevel,
    changeProgram,
    changeSubject,
    changeMode: (directSearch: boolean) => write({ mode: directSearch ? 'direct' : 'browse' }),
  };
}
