package domain

import "time"

// CompletionDue reports whether the worker may complete the session at now
// (D21): it is accepted and its scheduled end has passed; the end instant
// itself counts, as for the tutor's own completion (D06). The repository adds
// what only the database knows: no pending no-show report and no open problem
// report about the session.
func (s Session) CompletionDue(now time.Time) bool {
	return s.Status == Accepted && !now.Before(s.EndsAt)
}
