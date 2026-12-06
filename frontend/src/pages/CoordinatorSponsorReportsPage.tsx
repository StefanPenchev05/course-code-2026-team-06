import { SponsorReports } from '../features/sponsorReports';

/** /coordinator/sponsor-reports (#45): anonymous semester figures for sponsors (FR21). */
export function CoordinatorSponsorReportsPage() {
  return (
    <section className="page">
      <h1>Sponsor reports</h1>
      <p>
        A report shows how much tutoring took place in your faculty during one whole semester: active users, sessions held and
        the average rating. It names no person. If fewer than 5 people took part, all figures are hidden, and the average rating
        also needs at least 5 ratings. A semester can be reported 7 days after it ends. Every report for the same semester
        shows the figures of the first one.
      </p>
      <SponsorReports />
    </section>
  );
}
