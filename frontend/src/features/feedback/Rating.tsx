import { useId } from 'react';
import { usePolicy, type RatingScale } from '../../shared/policy';

/** Words for the steps of a five-step scale; other scales show numbers only. */
const LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

function steps(scale: RatingScale): number[] {
  const all: number[] = [];
  for (let score = scale.min_rating; score <= scale.max_rating; score++) all.push(score);
  return all;
}

/** A given rating: decorative stars plus the text "4 out of 5", on the policy's scale (FR9, D19). */
export function RatingStars({ rating }: { rating: number }) {
  const max = usePolicy().policy?.feedback.max_rating;
  if (max === undefined) return <span className="rating-value">{rating}</span>;
  const filled = Math.max(0, Math.min(max, Math.round(rating)));
  return (
    <span className="rating-value">
      <span className="stars" aria-hidden="true">
        {'★'.repeat(filled)}
        {'☆'.repeat(max - filled)}
      </span>{' '}
      {rating} out of {max}
    </span>
  );
}

/** An average such as "4.3 / 5"; just the number until the scale is loaded. */
export function AverageRating({ average, digits = 1 }: { average: number; digits?: number }) {
  const max = usePolicy().policy?.feedback.max_rating;
  return (
    <>
      {average.toFixed(digits)}
      {max === undefined ? '' : ` / ${max}`}
    </>
  );
}

interface RatingFieldProps {
  value: number | null;
  onChange: (rating: number) => void;
  scale: RatingScale;
  error?: string;
}

/** One radio button per step of the scale (1 = poor … 5 = excellent). Arrow keys move between them. */
export function RatingField({ value, onChange, scale, error }: RatingFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const scores = steps(scale);
  const worded = scores.length === LABELS.length;

  return (
    <fieldset className={['field', 'rating', error ? 'field--invalid' : ''].filter(Boolean).join(' ')}>
      <legend className="field__label">Rating</legend>
      <div className="rating__options">
        {scores.map((score, index) => (
          <label key={score} className="rating__option">
            <input
              type="radio"
              name={`${id}-rating`}
              value={score}
              checked={value === score}
              onChange={() => onChange(score)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            <span>{worded ? `${score} – ${LABELS[index]}` : score}</span>
          </label>
        ))}
      </div>
      {error && (
        <p className="field__error" id={errorId}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
