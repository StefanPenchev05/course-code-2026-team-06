package bootstrap

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	email "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/application"
	emailpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/infrastructure/postgres"
)

type monitoredQueue struct{ err error }

func (q *monitoredQueue) QueueHealth(context.Context) (emailpg.QueueHealth, error) {
	return emailpg.QueueHealth{Pending: 2, Failed: 1, OldestPendingSeconds: 10}, q.err
}

func TestWorkerMonitorReadinessRecovery(t *testing.T) {
	health := &workerHealth{}
	queue := &monitoredQueue{}
	var pingErr error
	handler := workerMonitor(health, queue, func(context.Context) error { return pingErr },
		workerConfig{expirationInterval: time.Second, emailInterval: time.Second, email: email.Config{BatchSize: 1, SendTimeout: time.Second}})
	check := func(path string, code int) string {
		t.Helper()
		result := httptest.NewRecorder()
		handler.ServeHTTP(result, httptest.NewRequest(http.MethodGet, path, nil))
		if result.Code != code || result.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s returned HTTP %d", path, result.Code)
		}
		return result.Body.String()
	}
	check("/livez", 200)
	check("/readyz", 503)
	health.completed(&health.email, nil)
	health.completed(&health.expiration, nil)
	check("/readyz", 200)
	pingErr, queue.err = errors.New("private dependency error"), errors.New("private queue error")
	check("/readyz", 503)
	check("/livez", 200)
	check("/metrics", 503)
	pingErr, queue.err = nil, nil
	health.completed(&health.email, errors.New("iteration failed"))
	check("/readyz", 503)
	health.completed(&health.email, nil)
	check("/readyz", 200)
	check("/metrics", 200)
	health.expiration.FinishedAt = time.Now().Add(-time.Hour)
	check("/readyz", 503)
}
