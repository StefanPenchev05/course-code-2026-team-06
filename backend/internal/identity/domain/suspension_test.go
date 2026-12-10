package domain

import (
	"errors"
	"strings"
	"testing"
)

func TestSuspensionRules(t *testing.T) {
	for _, text := range []string{"", " \t\u2003", "a\x00b", string([]byte{0xff}), strings.Repeat("é", 1001)} {
		if _, err := SuspensionReason(text); !errors.Is(err, ErrInvalid) {
			t.Fatal("invalid reason accepted")
		}
	}
	if got, err := SuspensionReason("  " + strings.Repeat("é", 1000) + "  "); err != nil || len(got) != 2000 {
		t.Fatal(got, err)
	}
	// An active student can only be suspended, a suspended one only reinstated.
	active := Principal{ID: "target", Student: true}
	suspended := Principal{ID: "target", Student: true, Suspended: true}
	if err := active.CanBeSuspended(); err != nil {
		t.Fatal(err)
	}
	if err := suspended.CanBeReinstated(); err != nil {
		t.Fatal(err)
	}
	if err := suspended.CanBeSuspended(); !errors.Is(err, ErrConflict) {
		t.Fatal(err)
	}
	if err := active.CanBeReinstated(); !errors.Is(err, ErrConflict) {
		t.Fatal(err)
	}
	// A closed account accepts neither decision.
	for _, p := range []Principal{active, suspended} {
		p.Closed = true
		if err := p.CanBeSuspended(); !errors.Is(err, ErrConflict) {
			t.Fatal(err)
		}
		if err := p.CanBeReinstated(); !errors.Is(err, ErrConflict) {
			t.Fatal(err)
		}
	}
	// Only student accounts are administered here.
	coordinator := Principal{ID: "coordinator only"}
	if err := coordinator.CanBeSuspended(); !errors.Is(err, ErrNotFound) {
		t.Fatal(err)
	}
	if err := coordinator.CanBeReinstated(); !errors.Is(err, ErrNotFound) {
		t.Fatal(err)
	}
}
