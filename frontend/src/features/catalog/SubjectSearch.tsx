import { BookOpen, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/errors';
import { usePagedList } from '../../shared/hooks/usePagedList';
import { Alert, Button, Spinner, TextField } from '../../shared/ui';
import { catalogApi } from './api';
import type { Subject } from './types';

interface Props {
  selected: Subject | null;
  onSelect: (subject: Subject | null) => void;
  programId?: string;
  programContext?: 'own' | 'selected';
  /** Lists only subjects that also belong to this program: the student's own (D03). */
  sharedWith?: string;
  error?: string;
}

export function SubjectSearch(props: Props) {
  if (props.selected)
    return (
      <div className="field">
        <span className="field__label">Subject</span>
        <p className="subject-chosen">
          <strong>{props.selected.name}</strong> <span className="muted">({props.selected.code})</span>{' '}
          <Button variant="link" onClick={() => props.onSelect(null)}>
            Change subject
          </Button>
        </p>
      </div>
    );
  return <SubjectInput key={(props.programId ?? 'global') + '#' + (props.sharedWith ?? '')} {...props} />;
}

function SubjectInput({ programId, programContext = 'own', sharedWith, onSelect, error }: Props) {
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const query = text.trim();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const canSearch = Boolean(programId) || query.length >= 2;
  const listLabel = programId
    ? programContext === 'own'
      ? 'Subjects in your program'
      : 'Subjects in the selected program'
    : 'Matching subjects';
  return (
    <div>
      <TextField
        label="Subject"
        name="subject"
        type="search"
        placeholder="Search by subject name or code"
        autoComplete="off"
        maxLength={100}
        hint={
          (programId
            ? 'Filter subjects in this program by name or code.'
            : 'Type at least two letters of the subject name or code.') +
          (sharedWith ? ' Only subjects that are also part of your study program are listed.' : '')
        }
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={error}
      />
      <div aria-live="polite">
        {canSearch &&
          (query === debounced ? (
            <SubjectOptions
              key={query}
              query={query}
              programId={programId}
              sharedWith={sharedWith}
              label={listLabel}
              onSelect={onSelect}
            />
          ) : (
            <Spinner label="Searching subjects…" />
          ))}
      </div>
    </div>
  );
}

function SubjectOptions({
  query,
  programId,
  sharedWith,
  label,
  onSelect,
}: {
  query: string;
  programId?: string;
  sharedWith?: string;
  label: string;
  onSelect: (subject: Subject) => void;
}) {
  const fetchPage = useCallback(
    (offset: number, signal?: AbortSignal) =>
      programId
        ? catalogApi.programSubjects(programId, query, offset, signal, sharedWith)
        : catalogApi.searchSubjects(query, signal, offset, sharedWith),
    [programId, query, sharedWith],
  );
  const { state, loadMore, loadingMore, moreError, reload } = usePagedList(fetchPage);
  if (state.status === 'loading') return <Spinner label={programId ? 'Loading subjects…' : 'Searching subjects…'} />;
  if (state.status === 'error')
    return (
      <Alert
        action={
          <Button variant="link" onClick={reload}>
            Retry
          </Button>
        }
      >
        {errorMessage(state.error)}
      </Alert>
    );
  if (!state.items.length)
    return (
      <p className="muted">
        {query
          ? 'No subject matches “' + query + '”' + (sharedWith ? ' in your study program.' : '.')
          : sharedWith
            ? 'This program has no subjects in common with your study program, so it has no tutors you can book.'
            : 'This program has no subjects listed yet.'}
      </p>
    );
  return (
    <>
      <ul className="choice-list" aria-label={label}>
        {state.items.map((subject) => (
          <li key={subject.id}>
            <Button variant="ghost" type="button" className="choice-list__item" onClick={() => onSelect(subject)}>
              <BookOpen className="course-icon" size={20} aria-hidden />
              <span>
                <strong>{subject.name}</strong> <small>{subject.code}</small>
              </span>
              <ChevronRight size={16} aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      {moreError != null && <Alert>{errorMessage(moreError)}</Alert>}
      {state.hasMore && (
        <Button variant="link" onClick={loadMore} loading={loadingMore}>
          Show more subjects
        </Button>
      )}
    </>
  );
}
