package tutoringhttp

import (
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"strings"

	identityhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/interfaces/http"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
)

func submission(w http.ResponseWriter, r *http.Request) (application.Submission, error) {
	var in application.Submission
	const requestLimit = policy.TranscriptMaxBytes + 32*1024
	if r.ContentLength > requestLimit {
		return in, fmt.Errorf("%w: upload exceeds the allowed size", domain.ErrInvalid)
	}
	r.Body = http.MaxBytesReader(w, r.Body, requestLimit)
	media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || media != "multipart/form-data" {
		return in, errMultipart
	}
	reader, err := r.MultipartReader()
	if err != nil {
		return in, errMalformed
	}
	seen := map[string]bool{}
	for {
		part, err := reader.NextRawPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return in, uploadError(err)
		}
		key := part.FormName()
		if (key == "transcript" && seen[key]) || (part.FileName() != "" && key != "transcript") {
			return in, fmt.Errorf("%w: choose exactly one PDF", domain.ErrInvalid)
		}
		if seen[key] || part.Header.Get("Content-Transfer-Encoding") != "" {
			return in, errMalformed
		}
		seen[key] = true
		limit := 4000
		switch key {
		case "transcript":
			if typ := part.Header.Get("Content-Type"); typ != "" {
				media, _, err := mime.ParseMediaType(typ)
				if err != nil || (media != "application/pdf" && media != "application/octet-stream") {
					return in, fmt.Errorf("%w: choose a PDF document", domain.ErrInvalid)
				}
			}
			limit = policy.TranscriptMaxBytes
			if part.FileName() == "" {
				return in, domain.ErrInvalid
			}
		case "grade", "subject_id", "description":
			if strings.HasPrefix(part.Header.Get("Content-Type"), "multipart/") {
				return in, errMalformed
			}
		default:
			return in, errMalformed
		}
		b, err := io.ReadAll(io.LimitReader(part, int64(limit)+1))
		if err != nil {
			return in, uploadError(err)
		}
		if len(b) > limit {
			return in, fmt.Errorf("%w: %s exceeds the allowed size", domain.ErrInvalid, key)
		}
		switch key {
		case "transcript":
			in.Document = b
		case "subject_id":
			in.SubjectID = string(b)
		case "description":
			in.Description = string(b)
		case "grade":
			in.Grade, err = domain.ParseGrade(string(b))
			if err != nil {
				return in, err
			}
		}
	}
	// Count any multipart epilogue for chunked clients as well.
	if _, err := io.Copy(io.Discard, r.Body); err != nil {
		return in, uploadError(err)
	}
	if len(seen) != 4 {
		return in, fmt.Errorf("%w: subject, grade, description and transcript are required", domain.ErrInvalid)
	}
	return in, nil
}

var errMultipart = errors.New("use multipart/form-data for transcript submission")

func uploadError(err error) error {
	var size *http.MaxBytesError
	if errors.As(err, &size) {
		return fmt.Errorf("%w: upload exceeds the allowed size", domain.ErrInvalid)
	}
	return errMalformed
}
func (h *Handler) download(w http.ResponseWriter, r *http.Request) {
	p, _ := identityhttp.CurrentPrincipal(r.Context())
	b, err := h.service.Download(r.Context(), p, r.PathValue("id"))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", `attachment; filename="transcript.pdf"`)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(b)
}
