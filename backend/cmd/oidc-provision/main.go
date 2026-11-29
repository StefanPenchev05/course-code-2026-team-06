// oidc-provision is an offline command for trusted account operators.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/postgres"
	"github.com/jackc/pgx/v5/pgxpool"
)

type record struct {
	Subject       string `json:"subject"`
	UserID        string `json:"user_id"`
	Name          string `json:"name"`
	Email         string `json:"email"`
	StudentNumber string `json:"student_number"`
	ProgramID     string `json:"program_id"`
}

func main() {
	confirmed := flag.Bool("verified-record", false, "confirm you verified the stable subject and Tutti account or enrollment record independently")
	flag.Parse()
	if err := run(*confirmed, flag.Args(), os.Stdin); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(confirmed bool, args []string, input io.Reader) error {
	if !confirmed || len(args) != 1 || (args[0] != "link" && args[0] != "student") {
		return errors.New("usage: oidc-provision --verified-record (link|student) < verified-record.json")
	}
	var entry record
	dec := json.NewDecoder(io.LimitReader(input, 8193))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&entry); err != nil {
		return errors.New("invalid provisioning record")
	}
	if err := dec.Decode(new(any)); !errors.Is(err, io.EOF) || dec.InputOffset() >= 8193 {
		return errors.New("provide exactly one provisioning record")
	}
	details := domain.StudentDetails{Name: entry.Name, Email: entry.Email, StudentNumber: entry.StudentNumber, ProgramID: entry.ProgramID}
	if args[0] == "link" && (entry.UserID == "" || details != (domain.StudentDetails{})) ||
		args[0] == "student" && entry.UserID != "" {
		return errors.New("record fields do not match the operation")
	}

	issuer := os.Getenv("OIDC_ISSUER_URL")
	url, err := application.OIDCURL(issuer)
	if err != nil || (url.Scheme != "https" && os.Getenv("APP_ENV") != "development") {
		return errors.New("configure a trusted OIDC_ISSUER_URL")
	}
	database := os.Getenv("DATABASE_URL")
	if database == "" {
		return errors.New("DATABASE_URL is required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, database)
	if err != nil {
		return errors.New("invalid database configuration")
	}
	defer pool.Close()
	repo := postgres.New(pool)
	identity := domain.VerifiedIdentity{Issuer: issuer, Subject: entry.Subject}
	if args[0] == "link" {
		operator, err := application.NewTrustedOIDCProvisioner(repo, issuer)
		if err != nil {
			return errors.New("invalid trusted issuer")
		}
		if err := operator.LinkOIDCIdentity(ctx, entry.UserID, identity); err != nil {
			return safeError(err)
		}
	} else {
		id, err := application.ProvisionOIDCStudent(ctx, repo, issuer, strings.Split(os.Getenv("UNIVERSITY_EMAIL_DOMAINS"), ","), details, identity)
		if err != nil {
			return safeError(err)
		}
		fmt.Println(id)
	}
	return nil
}

func safeError(err error) error {
	switch {
	case errors.Is(err, domain.ErrConflict):
		return errors.New("provisioning conflicts with an existing account or binding")
	case errors.Is(err, domain.ErrInvalid):
		return errors.New("invalid student or provider identity")
	case errors.Is(err, domain.ErrForbidden), errors.Is(err, domain.ErrNotFound):
		return errors.New("account is unavailable for trusted linking")
	default:
		return errors.New("provisioning failed; no account or binding was issued")
	}
}
