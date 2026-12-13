package domain

import (
	"strings"
	"time"
	"unicode/utf8"
)

// SuspensionDecision is an authentic account transition, not a role approval.
type SuspensionDecision struct {
	ID, UserID, FacultyID, ActorID string
	WasSuspended, IsSuspended      bool
	Reason                         string
	At                             time.Time
}

func SuspensionReason(input string) (string, error) {
	text := strings.TrimSpace(input)
	if text == "" || len(text) > 2000 || !utf8.ValidString(text) || strings.ContainsRune(text, 0) {
		return "", ErrInvalid
	}
	return text, nil
}

// CanBeSuspended checks that the account is an open student account that is
// not suspended yet.
func (p Principal) CanBeSuspended() error {
	if err := p.administrableStudent(); err != nil {
		return err
	}
	if p.Suspended {
		return ErrConflict
	}
	return nil
}

// CanBeReinstated checks that the account is an open student account that is
// suspended now.
func (p Principal) CanBeReinstated() error {
	if err := p.administrableStudent(); err != nil {
		return err
	}
	if !p.Suspended {
		return ErrConflict
	}
	return nil
}

// administrableStudent is what both decisions share: only a student account
// can be suspended or reinstated, and never after it was closed.
func (p Principal) administrableStudent() error {
	if p.ID == "" || !p.Student {
		return ErrNotFound
	}
	if p.Closed {
		return ErrConflict
	}
	return nil
}
