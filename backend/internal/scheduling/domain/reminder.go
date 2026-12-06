package domain

import (
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

// ReminderLead is how long before the start a session reminder is due (FR20,
// D16); the number comes from the policy (D19).
func ReminderLead() time.Duration { return policy.Current().Reminders.Lead }

// The reminder follows the other lifecycle e-mails: no time, place or meeting
// link in the e-mail itself; both participants sign in for the details.
const ReminderSubject = "Tutoring session reminder"

var ReminderBody = "Your tutoring session starts in about " + policy.HoursText(ReminderLead()) + ". Sign in to Tutti for details."

// ReminderTime is when the reminder of the session becomes due.
func (s Session) ReminderTime() time.Time { return s.StartsAt.Add(-ReminderLead()) }

// GetsReminder reports whether the session qualifies for a reminder at all
// (D16): it is accepted and was accepted at least ReminderLead before its start.
// A late acceptance, less than 24 hours before the start, gets none, because its
// acceptance notice already falls inside that window. Exactly 24 hours is not
// late, the same boundary as a late cancellation.
func (s Session) GetsReminder() bool {
	return s.Status == Accepted && s.RespondedAt != nil && !s.RespondedAt.After(s.ReminderTime())
}

// ReminderDue reports whether the reminder should be queued at now: from the
// reminder time until the start, and never once the session has started.
func (s Session) ReminderDue(now time.Time) bool {
	return s.GetsReminder() && !now.Before(s.ReminderTime()) && now.Before(s.StartsAt)
}
