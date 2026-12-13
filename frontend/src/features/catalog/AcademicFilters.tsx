import { useEffect, useId, useRef, useState } from 'react';
import { Alert, Button, SelectField, TextField, Spinner } from '../../shared/ui';
import { errorMessage } from '../../shared/api/errors';
import { SubjectSearch } from './SubjectSearch';
import type { useAcademicSelection } from './useAcademicSelection';

type Selection = ReturnType<typeof useAcademicSelection>;

export function AcademicFilters({
  selection: s,
  facultyLocked = false,
  sharedWith,
}: {
  selection: Selection;
  facultyLocked?: boolean;
  /** A student's own program: only subjects shared with it are offered (D03), so no choice ends in an error. */
  sharedWith?: string;
}) {
  const fieldsId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const compact = !!s.subject && !facultyLocked;
  useEffect(() => {
    if (editing) dialog.current?.showModal();
  }, [editing]);
  const failure = [s.faculties, s.programs, s.lookup].find((item) => item.error);
  const chips = [
    ...(s.faculty ? [{ label: s.faculty.name, clear: () => s.changeFaculty('') }] : []),
    ...(s.level ? [{ label: s.level === 'MASTER' ? 'Master' : 'Bachelor', clear: () => s.changeLevel('') }] : []),
    ...(s.program ? [{ label: s.program.name, clear: () => s.changeProgram('') }] : []),
    ...(s.subject ? [{ label: s.subject.name + ' (' + s.subject.code + ')', clear: () => s.changeSubject(null) }] : []),
  ];
  const fields = (
    <div className="academic-fields" data-compact={(compact && !editing) || undefined}>
      {!s.direct && (
        <div className="academic-parents">
          {!facultyLocked && (
            <SelectField
              label="Faculty"
              value={s.facultyId}
              disabled={!s.faculties.data}
              onChange={(event) => s.changeFaculty(event.target.value)}
            >
              <option value="">{s.faculties.data ? 'Select a faculty' : 'Loading faculties…'}</option>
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
              <option value="">All study levels</option>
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
                    : 'Select a program'}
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
      {s.direct && !s.subject && (
        <p className="scope-note">
          {sharedWith
            ? 'Search the subjects of your study program. Tutors from other faculties are listed too when the subject is also part of their program.'
            : 'Search the university catalog. Shared subjects can match eligible tutors across faculties.'}
        </p>
      )}
      {s.direct || s.program ? (
        s.subjectId && !s.subject ? (
          !s.lookup.error && <Spinner label="Checking selected subject…" />
        ) : (
          <SubjectSearch
            selected={s.subject}
            onSelect={(subject) => {
              if (subject && editing) dialog.current?.close();
              s.changeSubject(subject);
              if (subject)
                requestAnimationFrame(() => {
                  if (toggle.current?.offsetWidth) toggle.current.focus();
                });
            }}
            programId={s.direct ? undefined : s.program?.id}
            programContext="selected"
            sharedWith={sharedWith}
          />
        )
      ) : (
        <TextField
          label="Subject"
          name="subject"
          type="search"
          value=""
          disabled
          placeholder="Choose a program first"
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
  );
  return (
    <section ref={panel} className="academic-panel" aria-label="Academic filters">
      {!facultyLocked && (
        <div className="discovery-modes" role="group" aria-label="Discovery method">
          <Button variant="ghost"
            type="button"
            aria-pressed={!s.direct}
            onClick={() => {
              if (s.direct) s.changeMode(false);
            }}
          >
            Browse by faculty
          </Button>
          <Button variant="ghost"
            type="button"
            aria-pressed={s.direct}
            onClick={() => {
              if (!s.direct) s.changeMode(true);
            }}
          >
            Search by subject
          </Button>
        </div>
      )}
      {(compact || editing) && (
        <Button variant="ghost"
          type="button"
          className="compact-filters-toggle"
          ref={toggle}
          aria-controls={editing ? fieldsId : undefined}
          aria-haspopup="dialog"
          aria-expanded={editing}
          onClick={() => setEditing(true)}
        >
          Edit academic filters
        </Button>
      )}
      {editing ? (
        <dialog
          className="filter-drawer"
          ref={dialog}
          id={fieldsId}
          aria-labelledby={fieldsId + '-title'}
          onClose={() => {
            setEditing(false);
            requestAnimationFrame(() => {
              (toggle.current ?? panel.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]'))?.focus();
            });
          }}
        >
          <header>
            <h2 id={fieldsId + '-title'}>Academic filters</h2>
            <Button variant="secondary" onClick={() => dialog.current?.close()}>
              Done
            </Button>
          </header>
          {fields}
        </dialog>
      ) : (
        fields
      )}
      {chips.length > 0 && (
        <div className="context-strip" aria-label="Selected academic context">
          {chips.map((chip, index) => (
            <Button variant="outline" size="small" className="context-chip" type="button" key={index} onClick={chip.clear} aria-label={'Remove ' + chip.label}>
              {chip.label} <span aria-hidden="true">×</span>
            </Button>
          ))}
          <Button variant="link" onClick={s.reset}>
            Clear filters
          </Button>
        </div>
      )}
    </section>
  );
}
