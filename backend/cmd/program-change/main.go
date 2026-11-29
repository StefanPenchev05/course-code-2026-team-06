// program-change applies an independently verified within-faculty enrollment record.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/bootstrap"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	confirmed := flag.Bool("verified-record", false, "confirm this change was verified against the university enrollment record")
	flag.Parse()
	if flag.NArg() != 0 || !*confirmed {
		fmt.Fprintln(os.Stderr, "Usage: program-change --verified-record < enrollment-change.json")
		os.Exit(1)
	}
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println("Verified program change is recorded.")
}

func run() error {
	payload, err := io.ReadAll(io.LimitReader(os.Stdin, 4097))
	if err != nil || len(payload) > 4096 {
		return errors.New("invalid program change record")
	}
	var change application.ProgramChange
	if err := json.Unmarshal(payload, &change); err != nil {
		return errors.New("invalid program change record")
	}
	database := os.Getenv("DATABASE_URL")
	if database == "" {
		return errors.New("operator DATABASE_URL is required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, database)
	if err != nil {
		return errors.New("invalid database configuration")
	}
	defer pool.Close()
	err = application.ApplyVerifiedProgramChange(ctx, bootstrap.NewProgramChangeOperator(pool), change)
	switch {
	case errors.Is(err, domain.ErrInvalid), errors.Is(err, domain.ErrNotFound):
		return errors.New("invalid student, program or evidence reference")
	case errors.Is(err, domain.ErrForbidden):
		return errors.New("verified active student and within-faculty transfer required")
	case errors.Is(err, domain.ErrConflict):
		return errors.New("program or evidence reference conflicts with the current record")
	case err != nil:
		return errors.New("program change failed")
	}
	return nil
}
