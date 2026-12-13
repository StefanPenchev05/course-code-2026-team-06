package worker

import (
	"context"
	"errors"
	"testing"
	"time"
)

type expirer func(context.Context, time.Time, int) (int, error)

func (f expirer) ExpireDueRequestsBatch(ctx context.Context, now time.Time, limit int) (int, error) {
	return f(ctx, now, limit)
}

func TestPollRepeatsEmptyAndFailedExpirationBatches(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	now := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	calls := 0
	transient := errors.New("temporary database failure")
	w := Expiration{BatchSize: 7, Now: func() time.Time { return now }, Service: expirer(
		func(ctx context.Context, at time.Time, limit int) (int, error) {
			if !at.Equal(now) || limit != 7 {
				t.Fatal(at, limit)
			}
			if _, ok := ctx.Deadline(); !ok {
				t.Fatal("database work must be bounded")
			}
			calls++
			switch calls {
			case 1:
				return 0, transient
			case 2:
				return 0, nil
			default:
				return 1, nil
			}
		})}
	Poll(ctx, time.Millisecond, func(ctx context.Context) {
		n, err := w.RunBatch(ctx)
		if calls == 1 && !errors.Is(err, transient) || calls == 2 && (err != nil || n != 0) {
			t.Fatal(n, err)
		}
		if calls == 3 {
			if err != nil || n != 1 {
				t.Fatal(n, err)
			}
			cancel()
		}
	})
	if calls != 3 {
		t.Fatalf("got %d calls", calls)
	}
	Poll(ctx, time.Hour, func(context.Context) { t.Fatal("cancelled worker took new work") })
}

// D15, the professor's Deliverable 2 question: 200 requests due at once used to
// need four 10-second iterations. One cycle now drains them in full batches.
func TestRunCycleDrainsFullBatches(t *testing.T) {
	due, calls, clock := 200, 0, 0
	w := Expiration{BatchSize: 50, MaxBatches: 20, Now: func() time.Time {
		clock++
		return time.Date(2027, 1, 1, 0, 0, clock, 0, time.UTC)
	}, Service: expirer(func(ctx context.Context, _ time.Time, limit int) (int, error) {
		if _, ok := ctx.Deadline(); !ok || limit != 50 {
			t.Fatal("each batch must be bounded", limit)
		}
		calls++
		n := min(due, limit)
		due -= n
		return n, nil
	})}
	n, err := w.RunCycle(context.Background())
	if err != nil || n != 200 || due != 0 || calls != 5 || clock != 5 {
		t.Fatalf("expired %d in %d batches with %d clock readings: %v", n, calls, clock, err)
	}
	if n, err := w.RunCycle(context.Background()); err != nil || n != 0 || calls != 6 {
		t.Fatal("an empty cycle should stop after one query", n, calls, err)
	}
}

func TestRunCycleStopsAtCapAndOnError(t *testing.T) {
	calls := 0
	full := expirer(func(context.Context, time.Time, int) (int, error) { calls++; return 50, nil })
	now := func() time.Time { return time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC) }
	if n, err := (Expiration{Service: full, BatchSize: 50, MaxBatches: 3, Now: now}).RunCycle(context.Background()); err != nil || n != 150 || calls != 3 {
		t.Fatal("cap ignored", n, calls, err)
	}
	calls = 0
	if n, err := (Expiration{Service: full, BatchSize: 50, Now: now}).RunCycle(context.Background()); err != nil || n != 50 || calls != 1 {
		t.Fatal("a missing cap must mean one batch", n, calls, err)
	}
	calls = 0
	failure := errors.New("temporary database failure")
	failing := expirer(func(context.Context, time.Time, int) (int, error) {
		calls++
		if calls == 2 {
			return 0, failure
		}
		return 50, nil
	})
	if n, err := (Expiration{Service: failing, BatchSize: 50, MaxBatches: 20, Now: now}).RunCycle(context.Background()); !errors.Is(err, failure) || n != 50 || calls != 2 {
		t.Fatal("a failed batch must end the cycle and keep earlier work", n, calls, err)
	}
}

type reminder func(context.Context, time.Time, int) (int, error)

func (f reminder) QueueDueRemindersBatch(ctx context.Context, now time.Time, limit int) (int, error) {
	return f(ctx, now, limit)
}

// D16: reminders are drained in the same bounded way as expirations.
func TestRemindersRunCycleDrainsBatches(t *testing.T) {
	due, calls := 120, 0
	w := Reminders{BatchSize: 50, MaxBatches: 20, Now: func() time.Time { return time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC) },
		Service: reminder(func(ctx context.Context, _ time.Time, limit int) (int, error) {
			if _, ok := ctx.Deadline(); !ok || limit != 50 {
				t.Fatal("each reminder batch must be bounded", limit)
			}
			calls++
			n := min(due, limit)
			due -= n
			return n, nil
		})}
	if n, err := w.RunCycle(context.Background()); err != nil || n != 120 || calls != 3 || due != 0 {
		t.Fatalf("queued %d reminders in %d batches: %v", n, calls, err)
	}
	failure := errors.New("temporary database failure")
	w.Service = reminder(func(context.Context, time.Time, int) (int, error) { return 0, failure })
	if n, err := w.RunCycle(context.Background()); !errors.Is(err, failure) || n != 0 {
		t.Fatal(n, err)
	}
}

type completer func(context.Context, time.Time, int) (int, error)

func (f completer) CompleteEndedSessionsBatch(ctx context.Context, now time.Time, limit int) (int, error) {
	return f(ctx, now, limit)
}

// D21: ended sessions are completed in the same bounded way as expirations.
func TestCompletionsRunCycleDrainsBatches(t *testing.T) {
	ended, calls := 120, 0
	w := Completions{BatchSize: 50, MaxBatches: 20, Now: func() time.Time { return time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC) },
		Service: completer(func(ctx context.Context, _ time.Time, limit int) (int, error) {
			if _, ok := ctx.Deadline(); !ok || limit != 50 {
				t.Fatal("each completion batch must be bounded", limit)
			}
			calls++
			n := min(ended, limit)
			ended -= n
			return n, nil
		})}
	if n, err := w.RunCycle(context.Background()); err != nil || n != 120 || calls != 3 || ended != 0 {
		t.Fatalf("completed %d sessions in %d batches: %v", n, calls, err)
	}
	failure := errors.New("temporary database failure")
	w.Service = completer(func(context.Context, time.Time, int) (int, error) { return 0, failure })
	if n, err := w.RunCycle(context.Background()); !errors.Is(err, failure) || n != 0 {
		t.Fatal(n, err)
	}
}
