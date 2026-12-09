import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { testCatalog } from './env';

export function fixture(name: string) {
  return readFileSync(resolve('../backend/tests/fixtures/transcripts', name + '.pdf'));
}

// Fixed-width substitution keeps PDF stream lengths and xref offsets valid.
export function transcript(grade: number) {
  const { subjectCode, subjectName } = testCatalog();
  const marker = 'SUBJECTPLACEHOLDER' + ' '.repeat(120) + 'GRADEPLACEHOLDER';
  const row = `${subjectCode}  ${subjectName}  ${grade.toFixed(2)}`;
  const pdf = fixture('browser-template').toString('latin1');
  if (row.length > marker.length || !pdf.includes(marker)) throw new Error('Invalid synthetic PDF template');
  return {
    name: 'synthetic-transcript.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf.replace(marker, row.padEnd(marker.length)), 'latin1'),
  };
}
