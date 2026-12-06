import { errorMessage } from '../../shared/api/errors';
import type { ReportableSemester, Sponsor, SponsorReport } from './types';

/** The plain-text thanks (FR22, D18): "Tutti is supported by A, B and C." Empty without sponsors. */
export function acknowledgement(names: readonly string[]): string {
  const clean = names.map((name) => name.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  const list = clean.length === 1 ? clean[0] : `${clean.slice(0, -1).join(', ')} and ${clean[clean.length - 1]}`;
  return `Tutti is supported by ${list}.`;
}

/** Names from the public { data: [{ name }] } answer. Anything unexpected counts as no sponsor. */
export function sponsorNames(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((item: unknown) => {
    const name = typeof item === 'object' && item !== null ? (item as { name?: unknown }).name : undefined;
    return typeof name === 'string' ? [name] : [];
  });
}

export function sponsorLabel(sponsor: Sponsor): string {
  return sponsor.is_active ? sponsor.name : `${sponsor.name} (no longer active)`;
}

/** "Summer 2026 (ended 1 July 2026)": semesters end at midnight, so the label shows the end instant's day. */
export function semesterLabel(semester: ReportableSemester): string {
  return `${semester.name} (ended ${formatDate(semester.ends_at)})`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

/** A YYYY-MM-DD calendar day, shown without any time zone shift. */
export function formatDay(day: string): string {
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

export function periodText(report: Pick<SponsorReport, 'period_start' | 'period_end'>): string {
  return `${formatDay(report.period_start)} – ${formatDay(report.period_end)}`;
}

/** "4.50 / 5" on the policy's scale (D19), or "Hidden". */
export function averageText(average: number | null, maxRating: number): string {
  return average === null ? 'Hidden' : `${average.toFixed(2)} / ${maxRating}`;
}

/**
 * Why figures are missing, in the same words as the CSV file; null when everything is shown.
 * `minimumGroup` is the policy's minimum number of people and of ratings (D17, D19).
 */
export function reportNote(report: Pick<SponsorReport, 'figures_hidden' | 'average_rating'>, minimumGroup: number): string | null {
  if (report.figures_hidden) return `Fewer than ${minimumGroup} people took part, so the figures are hidden.`;
  if (report.average_rating === null) return `Fewer than ${minimumGroup} ratings, so the average rating is hidden.`;
  return null;
}

export function createError(error: unknown): string {
  return errorMessage(error, {
    404: 'This sponsor or semester no longer exists. Reload the page and choose again.',
    409: 'A report for this sponsor and semester already exists. You can download it from the list below.',
  });
}
