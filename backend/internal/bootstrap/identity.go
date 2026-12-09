// Package bootstrap wires the Tutti API's infrastructure and modules.
package bootstrap

import (
	"context"
	"errors"
	"fmt"
	transcriptpdf "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/infrastructure/pdf"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/redis/go-redis/v9"

	catalog "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/application"
	catalogpostgres "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/infrastructure/postgres"
	cataloghttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/catalog/interfaces/http"
	coordination "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/application"
	coordpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/infrastructure/postgres"
	coordhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/coordination/interfaces/http"
	feedback "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/application"
	feedbackpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/infrastructure/postgres"
	feedbackhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/feedback/interfaces/http"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	oidcprovider "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/oidc"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/postgres"
	sessionredis "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/redis"
	identityhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/interfaces/http"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/observability"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/policy"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/realtime"
	scheduling "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
	schedulingdomain "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/domain"
	schedulingpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/infrastructure/postgres"
	schedulinghttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/interfaces/http"
	tutoring "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/application"
	tutoringpostgres "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/infrastructure/postgres"
	tutoringhttp "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/tutoring/interfaces/http"
)

func env(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok {
		return value
	}
	return fallback
}

func duration(key, fallback string) (time.Duration, error) {
	value, err := time.ParseDuration(env(key, fallback))
	if err != nil || value < time.Second || value > 30*24*time.Hour || value%time.Second != 0 {
		return 0, fmt.Errorf("%s must be a whole-second duration between 1s and 720h", key)
	}
	return value, nil
}

func number(key, fallback string, bits int) (uint64, error) {
	value, err := strconv.ParseUint(env(key, fallback), 10, bits)
	if err != nil {
		return 0, fmt.Errorf("%s must be an unsigned integer", key)
	}
	return value, nil
}

func browserOrigin(value string) (bool, error) {
	u, err := url.Parse(value)
	if err == nil && u.Hostname() != "" && u.User == nil && u.Path == "" && u.RawQuery == "" &&
		!u.ForceQuery && u.Fragment == "" && value == u.Scheme+"://"+u.Host {
		if u.Scheme == "https" {
			return true, nil
		}
		host := u.Hostname()
		if u.Scheme == "http" && (host == "localhost" || net.ParseIP(host).IsLoopback()) {
			return false, nil
		}
	}
	return false, fmt.Errorf("PUBLIC_ORIGIN must be an HTTPS origin or loopback HTTP origin without a path")
}

func Run(ctx context.Context, logger *slog.Logger) error {
	realtimeConfig, err := realtimeSettings()
	if err != nil {
		return err
	}
	stats := observability.New()
	origin := env("PUBLIC_ORIGIN", "http://localhost:8080")
	secure, err := browserOrigin(origin)
	if err != nil {
		return err
	}
	oidcConfig, developmentPasswords, err := authenticationSettings(origin, secure)
	if err != nil {
		return err
	}
	sessionTTL, err := duration("SESSION_TTL", "8h")
	if err != nil {
		return err
	}
	var passwords application.Passwords
	config := application.Config{
		Domains:    strings.Split(os.Getenv("UNIVERSITY_EMAIL_DOMAINS"), ","),
		SessionTTL: sessionTTL,
	}
	if developmentPasswords {
		config.ActivationTTL, err = duration("ACTIVATION_TTL", "24h")
		if err != nil {
			return err
		}
		passwords, err = developmentPasswordHasher()
		if err != nil {
			return err
		}
	}
	startup, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	pool, err := openDatabase(startup)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := checkPolicy(startup, pool); err != nil {
		return err
	}
	options, err := redis.ParseURL(env("REDIS_URL", "redis://127.0.0.1:6379/0"))
	if err != nil {
		return errors.New("invalid Redis connection configuration")
	}
	options.ContextTimeoutEnabled = true
	client := redis.NewClient(options)
	defer client.Close()
	if err := client.Ping(startup).Err(); err != nil {
		return errors.New("could not connect to Redis")
	}
	var sessions *sessionredis.Store
	if developmentPasswords {
		sessions = sessionredis.New(client)
	} else {
		sessions = sessionredis.NewSSO(client, oidcConfig.Issuer, origin)
	}
	service, err := application.New(startup, postgres.New(pool), sessions, passwords, config)
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	identity := identityhttp.New(service, origin, secure, logger)
	if developmentPasswords {
		identity.LimitDevelopmentAuth(sessionredis.NewDevelopmentAuthLimiter(client).Allow)
	}
	identity.RegisterRoutes(mux)
	if oidcConfig != nil {
		provider, err := oidcprovider.New(startup, *oidcConfig)
		if err != nil {
			return err
		}
		login := application.NewOIDCLogin(provider, sessionredis.NewOIDCTransactions(client), oidcConfig.TransactionTTL)
		identity.RegisterOIDC(mux, login, sessionredis.NewOIDCLimiter(client).Allow)
		resolver, err := application.NewOIDCIdentityResolver(postgres.New(pool), oidcConfig.Issuer)
		if err != nil {
			return err
		}
		authentication := application.NewOIDCAuthentication(application.NewOIDCCallback(provider, sessionredis.NewOIDCTransactions(client), oidcConfig.Issuer), resolver, service)
		identity.RegisterOIDCCallback(mux, authentication, oidcConfig.SuccessPath())
	}

	// D19: the business-rule numbers, public so the browser offers only allowed choices.
	mux.HandleFunc("GET /api/v1/public/policy", policy.ServeHTTP)
	catalogService := catalog.New(catalogpostgres.New(pool))
	cataloghttp.New(catalogService, logger).RegisterRoutes(mux, identity.RequireAuthentication)
	cataloghttp.New(catalogService, logger).RegisterSemesters(mux,
		catalog.NewCalendar(catalogpostgres.NewCalendar(pool, catalogpostgres.CalendarDependencies{}), time.Now), identity.RequireAuthentication)
	tutoringRepo := tutoringpostgres.New(pool, tutoringpostgres.Dependencies{
		Catalog:                func(tx pgx.Tx) catalog.AcademicCatalog { return catalog.New(catalogpostgres.InTransaction(tx)) },
		LockStudent:            postgres.LockStudent,
		LockCoordinatorFaculty: postgres.LockCoordinatorFaculty,
	})
	bookingService := newBookingService(pool)
	feedbackService := feedback.New(feedbackpg.New(pool, feedbackpg.Dependencies{
		Student: postgres.LockStudent, Session: schedulingpg.LockStudentSession,
	}), bookingService)
	feedbackhttp.New(feedbackService, logger).RegisterRoutes(mux, identity)
	tutoringService := tutoring.New(tutoringRepo, catalogService, feedbackService)
	if os.Getenv("APP_ENV") == "development" && os.Getenv("TUTTI_TRANSCRIPT_MODE") == "synthetic-delete-on-decision" {
		tutoringService.EnableSyntheticTranscripts(transcriptpdf.New(), catalogpostgres.New(pool))
	}
	tutoringhttp.New(tutoringService, logger).RegisterRoutes(mux, identity)
	schedulingService := scheduling.New(schedulingpg.New(pool, postgres.LockStudent), tutoringService, time.Now)
	schedulinghttp.New(schedulingService, logger).RegisterRoutes(mux, identity)
	schedulinghttp.NewBooking(bookingService, logger).RegisterRoutes(mux, identity)
	attendanceRepo := coordpg.NewAttendance(pool, coordpg.AttendanceDependencies{
		LockStudent:            postgres.LockStudent,
		LockCoordinatorFaculty: postgres.LockCoordinatorFaculty,
		HomeFaculty: func(ctx context.Context, tx pgx.Tx, program string) (string, error) {
			return catalog.New(catalogpostgres.InTransaction(tx)).GetProgramFaculty(ctx, program)
		},
		Sessions: schedulingpg.AttendanceSessions,
	})
	coordhttp.New(coordination.NewAttendance(attendanceRepo, time.Now), logger).RegisterRoutes(mux, identity)
	issueRepo := coordpg.NewIssues(pool, coordpg.IssueDependencies{
		LockStudent:            postgres.LockStudent,
		LockCoordinatorFaculty: postgres.LockCoordinatorFaculty,
		HomeFaculty: func(ctx context.Context, tx pgx.Tx, program string) (string, error) {
			return catalog.New(catalogpostgres.InTransaction(tx)).GetProgramFaculty(ctx, program)
		},
		LockParticipantSession: func(ctx context.Context, tx pgx.Tx, id, actor string) (schedulingdomain.Session, error) {
			return schedulingpg.AttendanceSessions(tx).LockParticipantSession(ctx, id, actor)
		},
	})
	coordhttp.NewIssues(coordination.NewIssues(issueRepo), logger).RegisterRoutes(mux, identity)
	monitoringRepo := coordpg.NewMonitoring(pool, coordpg.MonitoringDependencies{
		Faculty: postgres.ReadCoordinatorFaculty, Tutors: tutoringpostgres.Monitoring,
		Activity: feedbackpg.Monitoring, Scheduling: schedulingpg.Monitoring,
	})
	coordhttp.NewMonitoring(coordination.NewMonitoring(monitoringRepo), logger).RegisterRoutes(mux, identity)
	policyRepo := coordpg.NewPolicyCancellation(pool, coordpg.PolicyCancellationDependencies{
		LockCoordinatorFaculty: postgres.LockCoordinatorFaculty, Sessions: schedulingpg.PolicySessions,
	})
	coordhttp.NewPolicyCancellation(coordination.NewPolicyCancellation(policyRepo, time.Now), logger).RegisterRoutes(mux, identity)
	suspensionRepo := coordpg.NewSuspension(pool, coordpg.SuspensionDependencies{
		Accounts: postgres.SuspensionAccounts,
		Catalog:  func(tx pgx.Tx) catalog.AcademicCatalog { return catalog.New(catalogpostgres.InTransaction(tx)) },
		Sessions: schedulingpg.SuspensionSessions,
	})
	coordhttp.NewSuspension(coordination.NewSuspension(suspensionRepo, time.Now), logger).RegisterRoutes(mux, identity)
	coordhttp.NewAudit(coordination.NewAudit(coordpg.NewAudit(pool, coordpg.AuditDependencies{
		Faculty: postgres.ReadCoordinatorFaculty, Accounts: postgres.SuspensionHistory,
	})), logger).RegisterRoutes(mux, identity)
	coordhttp.NewFlaggedUsers(coordination.NewFlaggedUsers(coordpg.NewFlaggedUsers(pool, coordpg.FlaggedUsersDependencies{
		Faculty: postgres.ReadCoordinatorFaculty, Accounts: postgres.AccountStates,
	})), logger).RegisterRoutes(mux, identity)
	// FR21/FR22, D17/D18: anonymous sponsor reports and the public sponsor list.
	coordhttp.NewSponsorReports(coordination.NewSponsorReports(coordpg.NewSponsorReports(pool, coordpg.SponsorReportDependencies{
		ReadFaculty: postgres.ReadCoordinatorFaculty, LockFaculty: postgres.LockCoordinatorFaculty, Activity: feedbackpg.ReportActivity,
	}), time.Now), logger).RegisterRoutes(mux, identity)
	hub, err := realtime.NewHub(realtime.DefaultConfig(), stats)
	if err != nil {
		return err
	}
	defer func() {
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := hub.Shutdown(shutdown); err != nil {
			logger.Error("Realtime shutdown timed out")
		}
	}()
	stopRealtime, err := startRealtime(ctx, pool, client, hub, tutoringService, mux, identity, logger, realtimeConfig, stats)
	if err != nil {
		return err
	}
	defer stopRealtime()
	server := &http.Server{
		Addr:              env("HTTP_ADDR", "127.0.0.1:8080"),
		Handler:           apiHandler(mux, realtime.NewHandler(hub, identity, origin), 10*time.Second),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 * 1024,
	}
	result := make(chan error, 1)
	go func() { result <- server.ListenAndServe() }()
	logger.Info("Tutti API listening", "address", server.Addr)
	select {
	case err := <-result:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		// Shutdown does not track hijacked sockets; close/join them explicitly.
		socketErr := hub.Shutdown(shutdown)
		return errors.Join(socketErr, server.Shutdown(shutdown))
	}
}
