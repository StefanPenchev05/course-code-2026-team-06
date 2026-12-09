package tutoringhttp

import (
	"bytes"
	"errors"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
	"mime/multipart"
	"net/http/httptest"
	"testing"
)

func TestStrictMultipart(t *testing.T) {
	for _, c := range []struct {
		name      string
		files     int
		extra     string
		size      int
		malformed bool
	}{
		{"valid", 1, "", 60, false}, {"missing", 0, "", 0, false}, {"empty", 1, "", 0, false},
		{"two files", 2, "", 60, false}, {"duplicate grade", 1, "grade", 60, true}, {"unexpected", 1, "extra", 60, true},
		{"oversize", 1, "", policy.TranscriptMaxBytes + 1, false}, {"exact limit", 1, "", policy.TranscriptMaxBytes, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			var body bytes.Buffer
			w := multipart.NewWriter(&body)
			for key, value := range map[string]string{"subject_id": "test", "grade": "17.50", "description": "Example"} {
				w.WriteField(key, value)
			}
			if c.extra != "" {
				w.WriteField(c.extra, "extra")
			}
			for i := 0; i < c.files; i++ {
				part, _ := w.CreateFormFile("transcript", "academic.pdf")
				b := make([]byte, c.size)
				copy(b, "%PDF-1.7\n1 0 obj\n")
				part.Write(b)
			}
			w.Close()
			r := httptest.NewRequest("POST", "/", &body)
			r.Header.Set("Content-Type", w.FormDataContentType())
			in, err := submission(httptest.NewRecorder(), r)
			if err == nil {
				err = domain.ValidatePDF(in.Document)
			}
			switch {
			case c.name == "valid" || c.name == "exact limit":
				if err != nil {
					t.Fatal(err)
				}
			case c.malformed:
				if !errors.Is(err, errMalformed) {
					t.Fatal(err)
				}
			default:
				if !errors.Is(err, domain.ErrInvalid) {
					t.Fatal(err)
				}
			}
		})
	}
	var wire bytes.Buffer
	writer := multipart.NewWriter(&wire)
	writer.WriteField("subject_id", "test")
	writer.Close()
	wire.Write(make([]byte, policy.TranscriptMaxBytes+32*1024))
	req := httptest.NewRequest("POST", "/", &wire)
	req.ContentLength = -1
	req.Header.Set("Content-Type", writer.FormDataContentType())
	if _, err := submission(httptest.NewRecorder(), req); !errors.Is(err, domain.ErrInvalid) {
		t.Fatal("unbounded multipart epilogue", err)
	}
	r := httptest.NewRequest("POST", "/", nil)
	r.Header.Set("Content-Type", "application/json")
	if _, err := submission(httptest.NewRecorder(), r); !errors.Is(err, errMultipart) {
		t.Fatal(err)
	}
}
