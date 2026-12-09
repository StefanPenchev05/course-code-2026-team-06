import { useState, type FormEvent } from 'react';
import { availabilityApi } from '../availability/api';
import { availabilityError } from '../availability/errors';
import type { Window } from '../availability/types';
import { Button, Alert, SelectField, TextField } from '../../shared/ui';
import { useFocusOnFailure } from '../../shared/hooks/useFocusOnFailure';
import { MODE_LABEL, type SessionMode } from '../../shared/utils/datetime';
import { inputTime, resolveInputTime, type DateRange } from './dates';

export function AvailabilityEditor({ range, window, onSaved, onClose }: {
  range: DateRange;
  window?: Window;
  onSaved: (text: string) => void;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(() => inputTime(range.from));
  const [to, setTo] = useState(() => inputTime(range.to));
  const [mode, setMode] = useState<SessionMode>(window?.allowed_mode ?? 'BOTH');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { alertRef, signalFailure } = useFocusOnFailure();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const start = resolveInputTime(from, range.from);
    const end = resolveInputTime(to, range.to);
    if (!start || !end || start <= new Date() || start >= end) {
      setError(!start || !end
        ? 'Choose valid local times. A clock change can skip or repeat a time.'
        : 'Choose a future start and an end after it.');
      signalFailure();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = { starts_at: start.toISOString(), ends_at: end.toISOString(), allowed_mode: mode };
      if (window) await availabilityApi.replaceWindow(window.id, payload);
      else await availabilityApi.addWindow(payload);
      onSaved(window ? 'Availability updated.' : 'Availability published.');
    } catch (failure) {
      setError(availabilityError(failure));
      signalFailure();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form calendar-edit" onSubmit={(event) => void save(event)}>
      {error && <div ref={alertRef} tabIndex={-1}><Alert>{error}</Alert></div>}
      <TextField label="Start" name="starts_at" type="datetime-local" value={from} required onChange={(event) => setFrom(event.target.value)} />
      <TextField label="End" name="ends_at" type="datetime-local" value={to} required onChange={(event) => setTo(event.target.value)} />
      <SelectField label="Where" name="mode" value={mode} onChange={(event) => setMode(event.target.value as SessionMode)}>
        {Object.entries(MODE_LABEL).map(([value, name]) => <option value={value} key={value}>{name}</option>)}
      </SelectField>
      <div className="button-row">
        <Button type="submit" loading={busy}>{window ? 'Save changes' : 'Publish availability'}</Button>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}
