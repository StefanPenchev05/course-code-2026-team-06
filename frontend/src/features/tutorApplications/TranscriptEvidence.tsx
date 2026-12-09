import type { Transcript } from './types';

import { resultLabels } from './transcriptLabels';
export function TranscriptEvidence({ evidence, showGrade = true }: { evidence?: Transcript; showGrade?: boolean }) {
  if (!evidence) return <p className="muted">No transcript evidence recorded.</p>;
  return (
    <dl className="details">
      <dt>Transcript processing</dt>
      <dd>{resultLabels[evidence.extraction_result]}</dd>
      {showGrade && (
        <>
          <dt>Extracted grade</dt>
          <dd>
            {evidence.extracted_grade === null ? 'Requires manual verification' : evidence.extracted_grade + ' / 20'}
          </dd>
        </>
      )}
      <dt>Original PDF</dt>
      <dd>{evidence.file_available ? 'Retained for coordinator review' : 'Original transcript no longer retained.'}</dd>
    </dl>
  );
}
