package domain

import (
	"errors"
	"regexp"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
)

type TranscriptResult string

const (
	TranscriptMatch TranscriptResult = "MATCH"
	Mismatch        TranscriptResult = "MISMATCH"
	SubjectNotFound TranscriptResult = "SUBJECT_NOT_FOUND"
	Unreadable      TranscriptResult = "UNREADABLE"
)

var ErrTranscriptUnavailable = errors.New("transcript processing is unavailable")
var pdfHeader = regexp.MustCompile(`^%PDF-[12]\.[0-9](?:\r\n|\n|\r)`)
var pdfObject = regexp.MustCompile(`(?m)(?:^|[\r\n])[ \t]*[0-9]+[ \t]+[0-9]+[ \t]+obj\b`)

func ValidatePDF(b []byte) error {
	if len(b) > policy.TranscriptMaxBytes || !pdfHeader.Match(b) || !pdfObject.Match(b) {
		return errors.Join(ErrInvalid, errors.New("choose one recognizable PDF within the upload limit"))
	}
	return nil
}

// Only the selected subject's grade leaves the extraction adapter.
type Reading struct {
	Grade          *Grade
	MissingSubject bool
}

func (r Reading) Compare(declared Grade) TranscriptResult {
	if r.Grade == nil {
		if r.MissingSubject {
			return SubjectNotFound
		}
		return Unreadable
	}
	if *r.Grade == declared {
		return TranscriptMatch
	}
	return Mismatch
}

type Evidence struct {
	Result      TranscriptResult `json:"extraction_result"`
	Grade       *string          `json:"extracted_grade"`
	Available   bool             `json:"file_available"`
	Size        int              `json:"file_size_bytes,omitempty"`
	UploadedAt  *time.Time       `json:"uploaded_at,omitempty"`
	ProcessedAt *time.Time       `json:"processed_at,omitempty"`
	DeletedAt   *time.Time       `json:"file_deleted_at,omitempty"`
}
