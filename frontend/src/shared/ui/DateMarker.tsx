/** A compact date column for an agenda. The accessible name includes the full date. */
export function DateMarker({ dateTime, timeZone }: { dateTime: string; timeZone?: string }) {
  const date = new Date(dateTime);
  const parts = new Intl.DateTimeFormat(undefined, {
    timeZone,
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  }).formatToParts(date);

  return (
    <time
      className="date-marker"
      dateTime={dateTime}
      aria-label={new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: 'full' }).format(date)}
    >
      <span>{parts.find((part) => part.type === 'weekday')?.value}</span>
      <strong>{parts.find((part) => part.type === 'day')?.value}</strong>
      <span>{parts.find((part) => part.type === 'month')?.value}</span>
    </time>
  );
}
