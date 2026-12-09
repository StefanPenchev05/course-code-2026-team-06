package pdf

import (
	"context"
	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/domain"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
	"os"
	"path/filepath"
	"testing"
)

func TestActualPDFs(t *testing.T) {
	e := New()
	s := catalog.SubjectIdentity{Subject: catalog.Subject{Code: "PEER-001", Name: "Linear Algebra I"}}
	for _, c := range []struct {
		name     string
		declared domain.Grade
		result   domain.TranscriptResult
		grade    string
	}{
		{"matching-grade", 1750, domain.TranscriptMatch, "17.50"}, {"mismatching-grade", 1800, domain.Mismatch, "16.50"},
		{"subject-not-found", 1750, domain.SubjectNotFound, ""}, {"scanned-transcript", 1750, domain.Unreadable, ""},
		{"conflicting-grades", 1750, domain.Unreadable, ""}, {"decimal-comma", 1750, domain.TranscriptMatch, "17.50"},
		{"below-minimum-grade", 1800, domain.Mismatch, "12.00"}, {"password-protected", 1750, domain.Unreadable, ""},
		{"missing-grade", 1750, domain.Unreadable, ""}, {"page-limit", 1750, domain.Unreadable, ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			b, err := os.ReadFile(filepath.Join("../../../../tests/fixtures/transcripts", c.name+".pdf"))
			if err != nil {
				t.Fatal(err)
			}
			if err = domain.ValidatePDF(b); err != nil {
				t.Fatal(err)
			}
			r, err := e.Extract(context.Background(), b, s)
			if err != nil || r.Compare(c.declared) != c.result {
				t.Fatal(r, err)
			}
			if r.Grade != nil && r.Grade.String() != c.grade {
				t.Fatal("unexpected grade")
			}
		})
	}
}
func TestOperationalFailureAndCancellation(t *testing.T) {
	s := catalog.SubjectIdentity{}
	e := New()
	e.slots <- struct{}{}
	e.slots <- struct{}{}
	if _, err := e.Extract(context.Background(), nil, s); err != domain.ErrTranscriptUnavailable {
		t.Fatal("busy decoder accepted work", err)
	}
	<-e.slots
	<-e.slots
	e.python = filepath.Join(t.TempDir(), "absent")
	if _, err := e.Extract(context.Background(), nil, s); err != domain.ErrTranscriptUnavailable {
		t.Fatal("missing decoder misclassified", err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := New().Extract(ctx, nil, s); err != context.Canceled {
		t.Fatal("cancellation lost", err)
	}
}
func TestAmbiguousNameFallback(t *testing.T) {
	s := catalog.SubjectIdentity{Subject: catalog.Subject{Code: "CS1", Name: "Algorithms"}, AmbiguousName: true}
	if r := interpret("Algorithms 17", s); r.Grade != nil || r.MissingSubject {
		t.Fatal(r)
	}
	if r := interpret("Algorithms 17\nCS1 Algorithms 18", s); r.Grade == nil || *r.Grade != 1800 {
		t.Fatal(r)
	}
}
func TestRowBoundaries(t *testing.T) {
	s := catalog.SubjectIdentity{Subject: catalog.Subject{Code: "CS101", Name: "Algorithms"}}
	for _, row := range []string{"CS101 Algorithms 4 ECTS 18", "CS101 Algorithms 2026", "CS101 Algorithms pending\nCS102 Systems 17", "CS101 Algorithms 3.5/4"} {
		if r := interpret(row, s); r.Grade != nil || r.MissingSubject {
			t.Fatal(row, r)
		}
	}
	if r := interpret("CS101\nAlgorithms 17,25/20", s); r.Grade == nil || *r.Grade != 1725 {
		t.Fatal("wrapped label", r)
	}
	if !interpret("CS1010 Other course 18", s).MissingSubject {
		t.Fatal("code prefix matched")
	}
}
