import type { Session } from './types';

type CalendarSession = Pick<Session, 'id' | 'status' | 'starts_at' | 'ends_at' | 'subject_name' | 'mode' | 'meeting_room'>;

function timestamp(value: Date) {
  return value.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z');
}

function text(value: string) {
  return Array.from(value, char => {
    if (char === '\n') return '\\n';
    if (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) return '';
    return ['\\', ',', ';'].includes(char) ? '\\' + char : char;
  }).join('');
}

// Count UTF-8 bytes and keep each code point intact across continuation lines.
function fold(line: string) {
  let result = '';
  let used = 0;
  const encoder = new TextEncoder();
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (used + bytes > 75) {
      result += '\r\n ';
      used = 1;
    }
    result += char;
    used += bytes;
  }
  return result;
}

export function sessionCalendar(session: CalendarSession, generated = new Date()): string | null {
  if (session.status !== 'ACCEPTED') return null;
  const location = session.mode === 'ONLINE' ? 'Online (see Tutti for meeting details)' : session.meeting_room;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tutti//Peer tutoring//EN', 'BEGIN:VEVENT',
    'UID:' + text(session.id) + '@tutti', 'DTSTAMP:' + timestamp(generated),
    'DTSTART:' + timestamp(new Date(session.starts_at)), 'DTEND:' + timestamp(new Date(session.ends_at)),
    'SUMMARY:' + text('Tutoring · ' + session.subject_name),
    ...(location ? ['LOCATION:' + text(location)] : []),
    'CLASS:PRIVATE', 'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
