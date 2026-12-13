package bootstrap

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"

	email "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/application"
	emailpg "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/notifications/infrastructure/postgres"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/platform/worker"
)

type workerIteration struct {
	FinishedAt time.Time `json:"finished_at"`
	Succeeded  bool      `json:"succeeded"`
}

type workerHealth struct {
	mu                sync.Mutex
	expiration, email workerIteration
}

func (w *workerHealth) completed(job *workerIteration, err error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	*job = workerIteration{FinishedAt: time.Now().UTC(), Succeeded: err == nil}
}

func (w *workerHealth) last() (expiration, delivery workerIteration) {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.expiration, w.email
}

func workerMonitor(health *workerHealth, queue interface {
	QueueHealth(context.Context) (emailpg.QueueHealth, error)
}, ping func(context.Context) error, config workerConfig) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		ctx, cancel := context.WithTimeout(r.Context(), time.Second)
		defer cancel()
		expiration, delivery := health.last()
		deliveryBudget := email.DBTimeout + time.Duration(config.email.BatchSize)*(2*email.DBTimeout+config.email.SendTimeout)
		// Each drain starts no new batch after its budget, so its last batch ends
		// within the budget plus one batch timeout. A cycle drains expirations,
		// then reminders (D16), then ended sessions (D21).
		expirationBudget := 3 * (worker.ExpirationCycleBudget + worker.ExpirationBatchTimeout)
		if !expiration.Succeeded || !delivery.Succeeded ||
			time.Since(expiration.FinishedAt) > config.expirationInterval+expirationBudget+time.Second ||
			time.Since(delivery.FinishedAt) > config.emailInterval+deliveryBudget+time.Second ||
			ping(ctx) != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("GET /metrics", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/json")
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		expiration, delivery := health.last()
		snapshot, err := queue.QueueHealth(ctx)
		payload := struct {
			Expiration workerIteration      `json:"expiration"`
			Delivery   workerIteration      `json:"email_delivery"`
			Queue      *emailpg.QueueHealth `json:"notification_queue,omitempty"`
		}{Expiration: expiration, Delivery: delivery}
		if err == nil {
			payload.Queue = &snapshot
		} else {
			w.WriteHeader(http.StatusServiceUnavailable)
		}
		_ = json.NewEncoder(w).Encode(payload)
	})
	return mux
}
