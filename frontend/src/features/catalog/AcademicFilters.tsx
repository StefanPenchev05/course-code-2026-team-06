import { useId, useRef, useState } from 'react';
import { Alert, Button, SelectField, TextField, Spinner } from '../../shared/ui';
import { errorMessage } from '../../shared/api/errors';
import { SubjectSearch } from './SubjectSearch';
import type { useAcademicSelection } from './useAcademicSelection';

type Selection = ReturnType<typeof useAcademicSelection>;

export function AcademicFilters({
  selection: s,
  facultyLocked = false,
}: {
  selection: Selection;
  facultyLocked?: boolean;
}) {
  const fieldsId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [expandedSubject, setExpandedSubject] = useState('');
  const compact = !!s.subject && !facultyLocked;
  const expanded = !!s.subject && expandedSubject === s.subject.id;
  const failure = [s.faculties, s.programs, s.lookup].find((item) => item.error);
  const chips = [
    ...(s.faculty ? [{ label: s.faculty.name, clear: () => s.changeFaculty('') }] : []),
    ...(s.level ? [{ label: s.level === 'MASTER' ? 'Master' : 'Bachelor', clear: () => s.changeLevel('') }] : []),
    ...(s.program ? [{ label: s.program.name, clear: () => s.changeProgram('') }] : []),
    ...(s.subject ? [{ label: s.subject.name + ' (' + s.subject.code + ')', clear: () => s.changeSubject(null) }] : []),
  ];
  return (
    <section className="academic-panel" aria-label="Academic filters">
      {!facultyLocked && (
        <div className="discovery-modes" role="group" aria-label="Discovery method">
          <button
            type="button"
            aria-pressed={!s.direct}
            onClick={() => {
              if (s.direct) s.changeMode(false);
            }}
          >
            Browse by faculty
          </button>
          <button
            type="button"
            aria-pressed={s.direct}
            onClick={() => {
              if (!s.direct) s.changeMode(true);
            }}
          >
            Search by subject
          </button>
        </div>
      )}
      {compact && (
        <button
          type="button"
          className="compact-filters-toggle"
          ref={toggle}
          aria-controls={fieldsId}
          aria-expanded={expanded}
          onClick={() => setExpandedSubject(expanded ? '' : s.subject!.id)}
        >
          {expanded ? 'Hide filter controls' : 'Edit academic filters'}
        </button>
      )}
      <div id={fieldsId} className="academic-fields" data-compact={(compact && !expanded) || undefined}>
        {!s.direct && (
          <div className="academic-parents">
            {!facultyLocked && (
              <SelectField
                label="Faculty"
                value={s.facultyId}
                disabled={!s.faculties.data}
                onChange={(event) => s.changeFaculty(event.target.value)}
              >
                <option value="">{s.faculties.data ? 'Choose a faculty' : 'Loading faculties…'}</option>
                {s.faculties.data?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </SelectField>
            )}
            {!facultyLocked && (
              <SelectField
                label="Study level"
                value={s.level ?? ''}
                disabled={!s.facultyId}
                onChange={(event) => s.changeLevel(event.target.value)}
              >
                <option value="">All levels</option>
                <option value="BACHELOR">Bachelor</option>
                <option value="MASTER">Master</option>
              </SelectField>
            )}
            <SelectField
              label={facultyLocked ? 'Program' : 'Study program'}
              value={s.program?.id ?? ''}
              disabled={!s.programs.data}
              onChange={(event) => s.changeProgram(event.target.value)}
            >
              <option value="">
                {!s.facultyId
                  ? 'Choose a faculty first'
                  : !s.programs.data
                    ? 'Loading programs…'
                    : facultyLocked
                      ? 'All programs of your faculty'
                      : 'Choose a study program'}
              </option>
              {s.programs.data?.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SelectField>
          </div>
        )}
        {s.programs.data?.length === 0 && <p className="muted">No programs match this faculty and study level.</p>}
        {s.faculties.data?.length === 0 && <p className="muted">No faculties are currently listed.</p>}
        {s.direct && (
          <p className="scope-note">
            Search the university catalog. Shared subjects can match eligible tutors across faculties.
          </p>
        )}
        {s.direct || s.program ? (
          s.subjectId && !s.subject ? (
            !s.lookup.error && <Spinner label="Checking selected subject…" />
          ) : (
            <SubjectSearch
              selected={s.subject}
              onSelect={(subject) => {
                setExpandedSubject('');
                s.changeSubject(subject);
                if (subject)
                  requestAnimationFrame(() => {
                    if (toggle.current?.offsetWidth) toggle.current.focus();
                  });
              }}
              programId={s.direct ? undefined : s.program?.id}
              programContext="selected"
            />
          )
        ) : (
          <TextField
            label="Subject"
            name="subject"
            type="search"
            value=""
            disabled
            placeholder="Choose a study program first"
          />
        )}
        {failure && (
          <Alert
            action={
              <Button variant="link" onClick={failure.retry}>
                Retry
              </Button>
            }
          >
            {errorMessage(failure.error)}
          </Alert>
        )}
      </div>
      {chips.length > 0 && (
        <div className="context-strip" aria-label="Selected academic context">
          {chips.map((chip, index) => (
            <button type="button" key={index} onClick={chip.clear} aria-label={'Remove ' + chip.label}>
              {chip.label} <span aria-hidden="true">×</span>
            </button>
          ))}
          <Button variant="link" onClick={s.reset}>
            Reset filters
          </Button>
        </div>
      )}
    </section>
  );
}
