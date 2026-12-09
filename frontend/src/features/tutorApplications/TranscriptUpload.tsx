import { useId, useRef } from 'react';
import { Button } from '../../shared/ui';

interface Props {
  file: File | null;
  limit: number;
  disabled: boolean;
  error?: string;
  onChange: (file: File | null, error?: string) => void;
}

export function TranscriptUpload({ file, limit, disabled, error, onChange }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  function select(files: FileList | null) {
    if (disabled || !files?.length) return;
    const candidate = files[0];
    const problem =
      files.length !== 1
        ? 'Choose exactly one transcript.'
        : !candidate.size
          ? 'This file is empty.'
          : candidate.size > limit
            ? `Choose a PDF of at most ${limit / 1048576} MiB.`
            : !candidate.name.toLowerCase().endsWith('.pdf') || (candidate.type && candidate.type !== 'application/pdf')
              ? 'Choose a PDF document.'
              : undefined;
    onChange(problem ? null : candidate, problem);
    if (input.current) input.current.value = '';
  }
  return (
    <div
      className="card form"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        select(event.dataTransfer.files);
      }}
    >
      <label htmlFor={id}>Academic transcript</label>
      <input
        id={id}
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        disabled={disabled}
        aria-required="true"
        aria-invalid={Boolean(error)}
        aria-describedby={id + '-hint' + (error ? ' ' + id + '-error' : '')}
        onChange={(event) => select(event.target.files)}
      />
      <small id={id + '-hint'}>
        Choose or drop one PDF, up to {limit / 1048576} MiB. Only your faculty coordinator can download it during
        review.
      </small>
      {file && (
        <div className="button-row">
          <span>
            {file.name} · {Math.ceil(file.size / 1024)} KiB
          </span>
          <Button variant="link" disabled={disabled} onClick={() => onChange(null)}>
            Remove file
          </Button>
        </div>
      )}
      {error && (
        <span id={id + '-error'} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
