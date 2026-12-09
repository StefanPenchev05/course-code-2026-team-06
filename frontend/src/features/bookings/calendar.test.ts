import { describe, expect, it } from 'vitest';
import { sessionCalendar } from './calendar';

const session = {
  status: 'ACCEPTED' as const, id: 'demo', subject_name: 'Méthodes, théories; études',
  mode: 'ONSITE' as const, meeting_room: 'A101', starts_at: '2026-10-25T02:30:00+02:00', ends_at: '2026-10-25T02:30:00+01:00',
};

describe('participant calendar export', () => {
  it('preserves elapsed time across the autumn clock change and escapes subject text', () => {
    const data = sessionCalendar(session)!;
    expect(data).toContain('DTSTART:20261025T003000Z\r\nDTEND:20261025T013000Z');
    expect(data).toContain('SUMMARY:Tutoring · Méthodes\\, théories\\; études');
    expect(data).toContain('LOCATION:A101\r\nCLASS:PRIVATE');
  });

  it('folds multilingual text on UTF-8 boundaries and keeps line breaks inside a value', () => {
    const subject = '数学'.repeat(60) + '\nATTENDEE:test';
    const data = sessionCalendar({ ...session, subject_name: subject })!;
    expect(data.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(data.replaceAll('\r\n ', '')).toContain('数学'.repeat(60) + '\\nATTENDEE:test');
  });

  it('omits meeting links and refuses other session states', () => {
    const online = { ...session, mode: 'ONLINE' as const, meeting_link: 'https://meeting.example.test/private' };
    expect(sessionCalendar(online)).not.toContain(online.meeting_link);
    expect(sessionCalendar({ ...session, status: 'CANCELLED' })).toBeNull();
  });
});
