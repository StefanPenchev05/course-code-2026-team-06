export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="spinner" role="status" aria-live="polite">
      <span className="spinner__icon" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function PageLoader({ label }: { label?: string }) {
  return (
    <div className="page-loader">
      <Spinner label={label} />
    </div>
  );
}

export function ContentSkeleton({
  label,
  layout,
}: {
  label: string;
  layout: 'results' | 'profile' | 'calendar' | 'table';
}) {
  return (
    <div className={'content-skeleton skeleton-' + layout} role="status">
      <span>{label}</span>
      <div aria-hidden="true">
        {Array.from({ length: layout === 'profile' ? 2 : 3 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    </div>
  );
}
