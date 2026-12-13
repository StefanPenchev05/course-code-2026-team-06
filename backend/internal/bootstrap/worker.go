package bootstrap

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	email "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/application"
	emailpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/infrastructure/postgres"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/infrastructure/smtp"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/worker"
	scheduling "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/scheduling/application"
)

type workerConfig struct {
	expirationInterval, emailInterval time.Duration
	expirationBatch, expirationCycle  int
	email                             email.Config
	smtp                              smtp.Config
}

func workerSettings() (workerConfig, error) {
	var c workerConfig
	for _, item := range []struct {
		key, fallback string
		dst           *time.Duration
	}{
		{"WORKER_EXPIRATION_INTERVAL", "10s", &c.expirationInterval},
		{"WORKER_EMAIL_INTERVAL", "5s", &c.emailInterval},
		{"WORKER_EMAIL_LEASE", "90s", &c.email.Lease},
		{"WORKER_EMAIL_RETRY_BASE", "30s", &c.email.RetryBase},
		{"WORKER_EMAIL_RETRY_MAX", "30m", &c.email.RetryMax},
		{"SMTP_SEND_TIMEOUT", "20s", &c.email.SendTimeout},
		{"SMTP_CONNECT_TIMEOUT", "5s", &c.smtp.ConnectTimeout},
	} {
		value, err := duration(item.key, item.fallback)
		if err != nil {
			return c, err
		}
		*item.dst = value
	}
	for _, item := range []struct {
		key, fallback string
		max           int
		dst           *int
	}{
		{"WORKER_EXPIRATION_BATCH_SIZE", "50", scheduling.MaxExpirationBatchSize, &c.expirationBatch},
		{"WORKER_EXPIRATION_MAX_BATCHES", "20", 100, &c.expirationCycle},
		{"WORKER_EMAIL_BATCH_SIZE", "20", 100, &c.email.BatchSize},
		{"WORKER_EMAIL_MAX_ATTEMPTS", "5", 20, &c.email.MaxAttempts},
		{"SMTP_PORT", "587", 65535, &c.smtp.Port},
	} {
		value, err := number(item.key, item.fallback, 16)
		if err != nil || value < 1 || value > uint64(item.max) {
			return c, fmt.Errorf("%s must be between 1 and %d", item.key, item.max)
		}
		*item.dst = int(value)
	}
	c.smtp.Host, c.smtp.From = os.Getenv("SMTP_HOST"), os.Getenv("SMTP_FROM")
	c.smtp.Username, c.smtp.Password = os.Getenv("SMTP_USERNAME"), os.Getenv("SMTP_PASSWORD")
	if path := os.Getenv("SMTP_PASSWORD_FILE"); path != "" {
		if c.smtp.Password != "" {
			return c, errors.New("set only one of SMTP_PASSWORD and SMTP_PASSWORD_FILE")
		}
		file, err := os.Open(path)
		if err != nil {
			return c, errors.New("could not read SMTP_PASSWORD_FILE")
		}
		defer file.Close()
		secret, err := io.ReadAll(io.LimitReader(file, 4097))
		if err != nil || len(secret) > 4096 {
			return c, errors.New("SMTP_PASSWORD_FILE must be readable and at most 4096 bytes")
		}
		c.smtp.Password = strings.TrimSuffix(strings.TrimSuffix(string(secret), "\n"), "\r")
		if c.smtp.Password == "" {
			return c, errors.New("SMTP_PASSWORD_FILE must not be empty")
		}
	}
	c.smtp.TLSMode = env("SMTP_TLS_MODE", "starttls")
	c.smtp.CAFile = os.Getenv("SMTP_CA_FILE")
	c.smtp.SendTimeout = c.email.SendTimeout
	if c.expirationInterval > time.Hour || c.emailInterval > time.Hour {
		return c, errors.New("worker polling intervals must be between 1s and 1h")
	}
	if err := c.email.Validate(); err != nil {
		return c, errors.New("check SMTP_SEND_TIMEOUT, WORKER_EMAIL_LEASE and WORKER_EMAIL_RETRY settings")
	}
	return c, nil
}

// RunWorker uses a separate process and only connects to PostgreSQL and SMTP.
func RunWorker(ctx context.Context, logger *slog.Logger) error {
	c, err := workerSettings()
	if err != nil {
		return err
	}
	transport, err := smtp.New(c.smtp)
	if err != nil {
		return err
	}
	startup, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	pool, err := openDatabase(startup)
	if err != nil {
		return err
	}
	defer pool.Close()
	store := emailpg.New(pool)
	if err := store.Check(startup); err != nil {
		return errors.New("notification delivery schema unavailable; apply PostgreSQL migrations and check the worker database role")
	}
	if err := checkPolicy(startup, pool); err != nil {
		return err
	}
	address := os.Getenv("WORKER_MONITOR_ADDR")
	if err := validateMonitorAddress("WORKER_MONITOR_ADDR", address); err != nil {
		return err
	}
	health := &workerHealth{}
	stopMonitoring, err := startPrivateMonitor(address, workerMonitor(health, store, pool.Ping, c), logger)
	if err != nil {
		return err
	}
	defer stopMonitoring()
	delivery, err := email.New(store, transport, c.email)
	if err != nil {
		return err
	}
	delivery = delivery.WithObserver(func(event email.Event) {
		level := slog.LevelInfo
		if event.State != "sent" {
			level = slog.LevelWarn
		}
		logger.Log(context.Background(), level, "notification delivery",
			"notification_id", event.ID, "attempt", event.Attempt, "state", event.State,
			"failure_category", string(event.Failure), "retry_after", event.RetryAfter.String(),
			"lease_until", event.LeaseUntil.UTC(), "duration_ms", event.Duration.Milliseconds())
	})
	expiration := worker.Expiration{Service: newBookingService(pool), BatchSize: c.expirationBatch, MaxBatches: c.expirationCycle, Now: time.Now}
	reminders := worker.Reminders{Service: newReminderService(pool), BatchSize: scheduling.ReminderBatchSize, MaxBatches: c.expirationCycle, Now: time.Now}
	completions := worker.Completions{Service: newCompletionService(pool), BatchSize: scheduling.CompletionBatchSize, MaxBatches: c.expirationCycle, Now: time.Now}

	logger.Info("Tutti worker started", "expiration_interval", c.expirationInterval.String(),
		"expiration_batch_size", c.expirationBatch, "expiration_max_batches", c.expirationCycle, "email_interval", c.emailInterval.String())
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		worker.Poll(ctx, c.expirationInterval, func(ctx context.Context) {
			// D15: drain several bounded batches per cycle, not just one.
			n, err := expiration.RunCycle(ctx)
			if err != nil {
				reportWorkerError(ctx, logger, "expiration", err)
			} else if n > 0 {
				logger.Info("requests expired", "count", n)
			}
			// D16: the same cycle queues the due 24-hour session reminders.
			queued, reminderErr := reminders.RunCycle(ctx)
			if reminderErr != nil {
				reportWorkerError(ctx, logger, "reminders", reminderErr)
			} else if queued > 0 {
				logger.Info("session reminders queued", "count", queued)
			}
			// D21: and it completes the accepted sessions whose end has passed.
			completed, completionErr := completions.RunCycle(ctx)
			if completionErr != nil {
				reportWorkerError(ctx, logger, "completions", completionErr)
			} else if completed > 0 {
				logger.Info("sessions completed", "count", completed)
			}
			health.completed(&health.expiration, errors.Join(err, reminderErr, completionErr))
		})
	}()
	go func() {
		defer wg.Done()
		worker.Poll(ctx, c.emailInterval, func(ctx context.Context) {
			stats, err := delivery.RunBatch(ctx)
			health.completed(&health.email, err)
			if stats != (email.Stats{}) {
				logger.Info("email batch processed", "sent", stats.Sent, "retried", stats.Retried, "failed", stats.Failed, "lost_claims", stats.Lost)
			}
			if err != nil {
				reportWorkerError(ctx, logger, "email", err)
			}
		})
	}()
	wg.Wait()
	logger.Info("Tutti worker stopped")
	return nil
}

func reportWorkerError(ctx context.Context, logger *slog.Logger, job string, err error) {
	if ctx.Err() != nil {
		return
	}
	// SQL error details may include recipient data. Only log error classes.
	kind := "operation_error"
	if errors.Is(err, context.DeadlineExceeded) {
		kind = "timeout"
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		kind = pgErr.Code
	}
	logger.Error("background iteration failed", "job", job, "category", kind)
}
