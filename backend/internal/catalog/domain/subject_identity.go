package domain

// SubjectIdentity differentiates subjects sharing a display name in a program.
type SubjectIdentity struct {
	Subject
	AmbiguousName bool
}
