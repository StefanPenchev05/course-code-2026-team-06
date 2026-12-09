// Package worker runs bounded background iterations on a cancellable schedule.
package worker

import (
	"context"
	"time"
)

// Poll runs immediately, then waits between completed iterations.
func Poll(ctx context.Context, interval time.Duration, run func(context.Context)) {
	for ctx.Err() == nil {
		run(ctx)
		if ctx.Err() != nil {
			return
		}
		timer := time.NewTimer(interval)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
	}
}

const (
	// ExpirationBatchTimeout bounds one expiration transaction.
	ExpirationBatchTimeout = 20 * time.Second
	// ExpirationCycleBudget stops a cycle from starting further batches. With
	// the default 10 s interval a due request is expired within 15 s (D15).
	ExpirationCycleBudget = 5 * time.Second
)

type Expirer interface {
	ExpireDueRequestsBatch(context.Context, time.Time, int) (int, error)
}

type Expiration struct {
	Service   Expirer
	BatchSize int
	// MaxBatches caps the batches of one cycle; values below 1 mean 1.
	MaxBatches int
	Now        func() time.Time
}

func (e Expiration) RunBatch(ctx context.Context) (int, error) {
	ctx, cancel := context.WithTimeout(ctx, ExpirationBatchTimeout)
	defer cancel()
	return e.Service.ExpireDueRequestsBatch(ctx, e.Now(), e.BatchSize)
}

// RunCycle drains due requests in consecutive bounded batches, each its own
// short transaction with a fresh clock reading. It stops after a batch that is
// not full, after MaxBatches batches, once ExpirationCycleBudget has elapsed or
// at the first error. Requests it leaves are taken by the next cycle.
func (e Expiration) RunCycle(ctx context.Context) (int, error) {
	return drain(ctx, e.RunBatch, e.BatchSize, e.MaxBatches)
}

// Reminder queues the due 24-hour session reminders (FR20, D16).
type Reminder interface {
	QueueDueRemindersBatch(context.Context, time.Time, int) (int, error)
}

// Reminders runs in the same cycle as expiration, with the same bounds.
type Reminders struct {
	Service    Reminder
	BatchSize  int
	MaxBatches int
	Now        func() time.Time
}

func (r Reminders) RunBatch(ctx context.Context) (int, error) {
	ctx, cancel := context.WithTimeout(ctx, ExpirationBatchTimeout)
	defer cancel()
	return r.Service.QueueDueRemindersBatch(ctx, r.Now(), r.BatchSize)
}

// RunCycle drains due reminders like Expiration.RunCycle drains due requests.
func (r Reminders) RunCycle(ctx context.Context) (int, error) {
	return drain(ctx, r.RunBatch, r.BatchSize, r.MaxBatches)
}

// Completer completes accepted sessions whose scheduled end has passed (D21).
type Completer interface {
	CompleteEndedSessionsBatch(context.Context, time.Time, int) (int, error)
}

// Completions runs in the same cycle as expiration, with the same bounds.
type Completions struct {
	Service    Completer
	BatchSize  int
	MaxBatches int
	Now        func() time.Time
}

func (c Completions) RunBatch(ctx context.Context) (int, error) {
	ctx, cancel := context.WithTimeout(ctx, ExpirationBatchTimeout)
	defer cancel()
	return c.Service.CompleteEndedSessionsBatch(ctx, c.Now(), c.BatchSize)
}

// RunCycle drains ended sessions like Expiration.RunCycle drains due requests.
func (c Completions) RunCycle(ctx context.Context) (int, error) {
	return drain(ctx, c.RunBatch, c.BatchSize, c.MaxBatches)
}

func drain(ctx context.Context, batch func(context.Context) (int, error), size, maxBatches int) (int, error) {
	started := time.Now()
	total := 0
	for range max(maxBatches, 1) {
		n, err := batch(ctx)
		total += n
		if err != nil || n < size || time.Since(started) >= ExpirationCycleBudget {
			return total, err
		}
	}
	return total, nil
}
