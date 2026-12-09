// Package pdf runs the PDF decoder outside the API process.
package pdf

import (
	"bytes"
	"context"
	_ "embed"
	"errors"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/domain"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/domain"
	"golang.org/x/text/unicode/norm"
)

//go:embed reader.py
var reader string

type Extractor struct {
	slots  chan struct{}
	python string
}

func New() *Extractor {
	python := os.Getenv("TUTTI_TRANSCRIPT_PYTHON")
	if python == "" {
		python = "python3"
		if runtime.GOOS == "windows" {
			python = "python"
		}
	}
	return &Extractor{make(chan struct{}, 2), python}
}

func (e *Extractor) Extract(ctx context.Context, data []byte, subject catalog.SubjectIdentity) (domain.Reading, error) {
	select {
	case e.slots <- struct{}{}:
		defer func() { <-e.slots }()
	default:
		return domain.Reading{}, domain.ErrTranscriptUnavailable
	}
	limited, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	cmd := exec.CommandContext(limited, e.python, "-I", "-B", "-c", reader)
	// The parser needs system libraries, never API/database credentials.
	cmd.Env = []string{}
	for _, key := range []string{"SystemRoot", "WINDIR", "LANG", "LC_ALL"} {
		if value := os.Getenv(key); value != "" {
			cmd.Env = append(cmd.Env, key+"="+value)
		}
	}
	cmd.WaitDelay = time.Second
	cmd.Stdin = bytes.NewReader(data)
	out, err := cmd.Output()
	if ctx.Err() != nil {
		return domain.Reading{}, ctx.Err()
	}
	if err != nil {
		var failure *exec.ExitError
		if limited.Err() != nil || (errors.As(err, &failure) && failure.ExitCode() == 42) {
			return domain.Reading{}, nil
		}
		return domain.Reading{}, domain.ErrTranscriptUnavailable
	}
	return interpret(string(out), subject), nil
}

var gradeToken = regexp.MustCompile(`^([0-9]{1,2})(?:[.,]([0-9]{1,2}))?(?:\s*/\s*20)?$`)
var trailing = regexp.MustCompile(`^(.+?)\s+([0-9]{1,2}(?:[.,][0-9]{1,2})?(?:\s*/\s*20)?)$`)

func normalized(s string) string {
	return strings.ToLower(strings.Join(strings.Fields(norm.NFC.String(s)), " "))
}
func parseGrade(s string) *domain.Grade {
	m := gradeToken.FindStringSubmatch(s)
	if m == nil {
		return nil
	}
	whole, _ := strconv.Atoi(m[1])
	cents, _ := strconv.Atoi((m[2] + "00")[:2])
	g := domain.Grade(whole*100 + cents)
	if g > 2000 {
		return nil
	}
	return &g
}

func interpret(text string, subject catalog.SubjectIdentity) domain.Reading {
	if strings.TrimSpace(text) == "" {
		return domain.Reading{}
	}
	code, name := normalized(subject.Code), normalized(subject.Name)
	var coded, named []*domain.Grade
	// Join a wrapped label only when the two lines reconstruct the exact
	// catalog identity. A stand-alone number is never taken from the next row.
	lines := strings.Split(strings.ReplaceAll(text, "\f", "\n\n"), "\n")
	for i := 0; i < len(lines); i++ {
		line := lines[i]
		prefix := normalized(line)
		if prefix != "" && i+1 < len(lines) && strings.HasPrefix(code+" "+name, prefix+" ") {
			next := trailing.FindStringSubmatch(normalized(lines[i+1]))
			if next != nil && prefix+" "+next[1] == code+" "+name {
				line += " " + lines[i+1]
				i++
			}
		}
		row := normalized(strings.ReplaceAll(line, "|", " "))
		if row == "" {
			continue
		}
		// A row consists only of the catalog identity followed by a grade.
		// Never borrow a number from another row or an extra numeric column.
		label, value := row, ""
		if m := trailing.FindStringSubmatch(row); m != nil {
			label, value = m[1], m[2]
		}
		switch {
		case label == code+" "+name || label == code:
			coded = append(coded, parseGrade(value))
		case row == code || strings.HasPrefix(row, code+" "):
			coded = append(coded, nil)
		case label == name && !subject.AmbiguousName:
			named = append(named, parseGrade(value))
		case row == name || strings.HasPrefix(row, name+" ") || strings.HasSuffix(label, " "+name):
			named = append(named, nil)
		}
	}
	candidates := coded
	if len(candidates) == 0 {
		candidates = named
	}
	if len(candidates) == 0 {
		return domain.Reading{MissingSubject: true}
	}
	for _, g := range candidates {
		if g == nil || candidates[0] == nil || *g != *candidates[0] {
			return domain.Reading{}
		}
	}
	return domain.Reading{Grade: candidates[0]}
}
