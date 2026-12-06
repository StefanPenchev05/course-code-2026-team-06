package domain

// SemesterActivity is one faculty's tutoring in one semester, counted over
// currently COMPLETED sessions (FR21, D17). It is never shown as is: a
// sponsor report hides it when fewer people than the policy's minimum group took part.
type SemesterActivity struct {
	CompletedSessions int64
	// ActiveUsers counts the distinct students and tutors of those sessions.
	ActiveUsers int64
	RatingCount int64
	// AverageRating is the mean of the individual ratings, rounded to two
	// decimals, or nil without ratings.
	AverageRating *float64
}
