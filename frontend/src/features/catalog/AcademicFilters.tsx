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
  const failure = [s.faculties, s.programs, s.lookup].find((item) => item.error);
  const fields = (
    <div className="academic-fields">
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
            ? 'Find tutors across faculties for a subject in your program.'
            : 'Search across faculties.'}
        </p>
      )}
      {s.direct || s.program ? (
        s.subjectId && !s.subject ? (
          !s.lookup.error && <Spinner label="Checking selected subject…" />
        ) : (
          <SubjectSearch
            selected={s.subject}
            onSelect={s.changeSubject}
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
    <section className="academic-panel" aria-label="Academic filters">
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
      {fields}
      {(s.facultyId && !facultyLocked || s.program) && <Button variant="link" onClick={s.reset}>Clear filters</Button>}
    </section>
  );
}
