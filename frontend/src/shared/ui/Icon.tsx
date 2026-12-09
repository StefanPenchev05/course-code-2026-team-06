const paths = {
  academy: 'm2 8 10-5 10 5-10 5L2 8Zm4 4v5c4 3 8 3 12 0v-5M2 9v8',
  filters: 'M3 6h5m5 0h8M3 12h10m5 0h3M3 18h3m5 0h10M13 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm5 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm-7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  home: 'm2.5 10 9.5-8 9.5 8M5 9v12h5v-7h4v7h5V9',
  search: 'M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  calendar: 'M3 6h18v15H3zM7 3v6m10-6v6M3 11h18M7 15h2m3 0h2m3 0h1',
  book: 'M12 6c-3-2-6-2-10-2v14c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2Zm0 0v14',
  people: 'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2m17 0v-2a5 5 0 0 0-3-4.6M13.5 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3-3a3.5 3.5 0 0 1 0 6.5',
  list: 'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',
  chart: 'M3 3v18h18M7 16v-4m5 4V8m5 8V5',
  report: 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6',
  verify: 'm12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5l8-3Zm-4 9 3 3 5-6',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.5 9a2.5 2.5 0 1 1 4.2 1.8c-1.3.8-1.7 1.3-1.7 2.7M12 17h.01',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  signOut: 'M10 3H4v18h6m-2-9h13m-5-5 5 5-5 5',
  plus: 'M12 4v16M4 12h16',
  lightning: 'm13 2-9 12h7l-1 8 10-13h-7l1-7Z',
} as const;

export type IconName = keyof typeof paths;

/** Decorative companion to a visible label or a control's accessible name. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
}

export function Initials({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2);
  return <span className="initials" aria-hidden="true">{initials.toLocaleUpperCase()}</span>;
}
