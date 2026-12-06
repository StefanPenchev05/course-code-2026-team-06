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
	started := time.Now()
	total := 0
	for range max(e.MaxBatches, 1) {
		n, err := e.RunBatch(ctx)
		total += n
		if err != nil || n < e.BatchSize || time.Since(started) >= ExpirationCycleBudget {
			return total, err
		}
	}
	return total, nil
}
