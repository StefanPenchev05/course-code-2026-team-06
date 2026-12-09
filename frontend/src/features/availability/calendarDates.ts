/** Shift a civil date without stepping through local midnight or assuming a 24-hour day. */
export function shiftDate(date: string, days: number) {
  const utc = new Date(date + 'T12:00:00Z');
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

/** Find the first instant of a local date, including zones that change offset at midnight. */
export function localDayStart(key: string, formatter: Intl.DateTimeFormat) {
  const utc = Date.parse(key + 'T00:00:00Z');
  let low = utc - 36 * 3600000,
    high = utc + 36 * 3600000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (formatter.format(mid) < key) low = mid + 1;
    else high = mid;
  }
  return high;
}
