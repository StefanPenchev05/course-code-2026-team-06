import { Heading } from '../shared/components/Workspace';
import { SponsorReports } from '../features/sponsorReports';
import { daysText, usePolicy } from '../shared/policy';

/** /coordinator/sponsor-reports (#45): anonymous semester figures for sponsors (FR21). */
export function CoordinatorSponsorReportsPage() {
  const rules = usePolicy().policy?.sponsor_reports;
  return (
    <section className="page records">
      <Heading title="Sponsor reports" />
      <details>
        <summary>Privacy and reporting rules</summary>
        <p>
          A report shows how much tutoring took place in your faculty during one whole semester: active users, sessions
          held and the average rating. It names no person.{' '}
          {rules
            ? `If fewer than ${rules.minimum_group} people took part, all figures are hidden, and the average rating also needs at least ${rules.minimum_group} ratings. A semester can be reported ${daysText(rules.delay_days)} after it ends.`
            : 'If too few people took part, the figures are hidden. A semester can be reported a few days after it ends.'}{' '}
          Every report for the same semester shows the figures of the first one.
        </p>
      </details>
      <SponsorReports />
    </section>
  );
}
