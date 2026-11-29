package integration_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"runtime"
	"sync"
	"testing"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	sessionredis "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/redis"
	"golang.org/x/oauth2"
)

type loadSample struct {
	operation string
	code      int
	elapsed   time.Duration
}

func TestHTTP200Users(t *testing.T) {
	if os.Getenv("TUTTI_HTTP_LOAD") != "1" {
		t.Skip("opt-in: TUTTI_HTTP_LOAD=1")
	}
	isolatedRealtimeDatabase(t)
	f, now := productionRealtimeFixture(t)
	const users = 200
	const tutors = 10
	const rounds = 10
	base := now.Add(96 * time.Hour)
	for i := range tutors {
		f.exec(t, "INSERT INTO users(id,name,email) VALUES($1,'Synthetic load tutor',$2)", fixture(91000+i), fmt.Sprintf("load-tutor-%d@uni.example", i))
		f.exec(t, "INSERT INTO students VALUES($1::uuid,$1::text,$2)", fixture(91000+i), fixture(403))
		f.exec(t, "INSERT INTO student_verifications(student_id,faculty_id,status,reviewed_at,reviewed_by_coordinator_id) VALUES($1,$2,'APPROVED',now(),$3)", fixture(91000+i), fixture(401), fixture(bookingCoordinator))
		f.exec(t, "INSERT INTO tutor_profiles(student_id,description,approved_at) VALUES($1,'Synthetic workload tutor',now())", fixture(91000+i))
		f.exec(t, `INSERT INTO tutor_applications(id,student_id,faculty_id,description,status,reviewed_at,reviewed_by_coordinator_id)
			VALUES($1,$2,$3,'Synthetic approval','APPROVED',now(),$4)`, fixture(92000+i), fixture(91000+i), fixture(401), fixture(bookingCoordinator))
		f.exec(t, "INSERT INTO tutor_qualifications(id,application_id,student_id,subject_id,grade) VALUES($1,$2,$3,$4,18)", fixture(93000+i), fixture(92000+i), fixture(91000+i), fixture(405))
		f.exec(t, "INSERT INTO tutor_offerings(id,tutor_id,subject_id,qualification_id,description) VALUES($1,$2,$3,$4,'Synthetic offering')", fixture(94000+i), fixture(91000+i), fixture(405), fixture(93000+i))
		f.exec(t, "INSERT INTO availability_slots(id,tutor_id,starts_at,ends_at,allowed_mode) VALUES($1,$2,$3,$4,'ONLINE')", fixture(95000+i), fixture(91000+i), base, base.Add(12*time.Hour))
	}
	cookies := make([]*http.Cookie, users)
	store := sessionredis.New(f.redis)
	for i := range cookies {
		id := fixture(90000 + i)
		f.exec(t, "INSERT INTO users(id,name,email) VALUES($1,'Synthetic load student',$2)", id, fmt.Sprintf("http-load-%d@uni.example", i))
		f.exec(t, "INSERT INTO students VALUES($1::uuid,$1::text,$2)", id, fixture(403))
		f.exec(t, "INSERT INTO student_verifications(student_id,faculty_id,status,reviewed_at,reviewed_by_coordinator_id) VALUES($1,$2,'APPROVED',now(),$3)", id, fixture(401), fixture(bookingCoordinator))
		token := oauth2.GenerateVerifier()
		if err := store.Create(f.ctx, domain.OIDCHash(token), id, time.Hour); err != nil {
			t.Fatal(err)
		}
		cookies[i] = &http.Cookie{Name: "tutti_session", Value: token}
	}
	process := startRealtimeProcess(t, "http-load-test")
	transport := &http.Transport{MaxIdleConns: users, MaxIdleConnsPerHost: users}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport, Timeout: 12 * time.Second}
	samples := make(chan loadSample, users*rounds)
	fire := make([]chan struct{}, rounds)
	for i := range fire {
		fire[i] = make(chan struct{})
	}
	window := url.Values{"from": {base.Format(time.RFC3339)}, "to": {base.Add(12 * time.Hour).Format(time.RFC3339)}}.Encode()

	var deadlocksBefore, deadlocksAfter, dbMax int
	if err := f.db.QueryRow(f.ctx, "SELECT deadlocks,current_setting('max_connections')::int FROM pg_stat_database WHERE datname=current_database()").Scan(&deadlocksBefore, &dbMax); err != nil {
		t.Fatal(err)
	}
	// Ten synchronized bursts at two-second intervals model 200 users
	// with think time and a different cohort booking in each burst.
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	start := time.Now()
	for round := range rounds {
		if round > 0 {
			select {
			case <-ticker.C:
			case <-f.ctx.Done():
				t.Fatal("workload timed out")
			}
		}
		var cohort sync.WaitGroup
		for i, cookie := range cookies {
			cohort.Add(1)
			go func() {
				defer cohort.Done()
				operation, method := "search", "GET"
				path := "/tutors?subject_id=" + fixture(405)
				var body []byte
				pair := i / 2
				tutor := pair % tutors
				switch {
				case round == pair/10:
					operation, method, path = "booking", "POST", "/sessions"
					booking := f.payload(0, 94000+tutor, 95000+tutor)
					booking["starts_at"] = base.Add(time.Duration(pair/tutors) * time.Hour).Format(time.RFC3339)
					body, _ = json.Marshal(booking)
				case (round+i)%2 == 0:
					operation, path = "availability", "/tutors/"+fixture(91000+tutor)+"/availability?"+window
				}
				req, _ := http.NewRequestWithContext(f.ctx, method, process.base+"/api/v1"+path, bytes.NewReader(body))
				req.AddCookie(cookie)
				req.Header.Set("Origin", process.base)
				req.Header.Set("Content-Type", "application/json")
				<-fire[round]
				began := time.Now()
				code := 0
				resp, err := client.Do(req)
				if err == nil {
					_, err = io.Copy(io.Discard, resp.Body)
					resp.Body.Close()
					if err == nil {
						code = resp.StatusCode
					}
				}
				samples <- loadSample{operation, code, time.Since(began)}
			}()
		}
		close(fire[round])
		cohort.Wait()
	}
	elapsed := time.Since(start)
	close(samples)
	if err := f.db.QueryRow(f.ctx, "SELECT deadlocks FROM pg_stat_database WHERE datname=current_database()").Scan(&deadlocksAfter); err != nil {
		t.Fatal(err)
	}
	type operationReport struct {
		Responses  map[int]int        `json:"responses"`
		Latency    map[string]float64 `json:"latency"`
		Over2s     int                `json:"over_2_seconds"`
		MaxMS      float64            `json:"max_ms"`
		Unexpected int                `json:"unexpected"`
	}
	reports := map[string]*operationReport{}
	durations := map[string][]time.Duration{}
	unexpected, consideredSlow, expectedConflicts := 0, 0, 0
	for sample := range samples {
		item := reports[sample.operation]
		if item == nil {
			item = &operationReport{Responses: map[int]int{}}
			reports[sample.operation] = item
		}
		durations[sample.operation] = append(durations[sample.operation], sample.elapsed)
		item.Responses[sample.code]++
		item.MaxMS = max(item.MaxMS, float64(sample.elapsed)/float64(time.Millisecond))
		want := http.StatusOK
		if sample.operation == "booking" {
			want = http.StatusCreated
		}
		if sample.operation == "booking" && sample.code == http.StatusConflict {
			expectedConflicts++
		} else if sample.code != want {
			item.Unexpected++
			unexpected++
		}
		if sample.elapsed > 2*time.Second {
			item.Over2s++
			consideredSlow++
		}
	}
	for name, item := range reports {
		item.Latency = loadPercentiles(durations[name])
	}
	total := rounds * users
	report, err := json.Marshal(map[string]any{
		"users": users, "tutors": tutors, "rounds": rounds, "duration_seconds": elapsed.Seconds(),
		"throughput_rps": float64(total) / elapsed.Seconds(), "expected_conflicts": expectedConflicts,
		"unexpected_error_rate": float64(unexpected) / float64(total), "operations": reports,
		"go": runtime.Version(), "host_os": runtime.GOOS, "cpu_count": runtime.NumCPU(),
		"db_max_connections": dbMax, "db_deadlocks_delta": deadlocksAfter - deadlocksBefore,
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("HTTP_LOAD_RESULT %s", report)
	f.count(t, users/2, "SELECT count(*) FROM tutoring_sessions WHERE tutor_id IN (SELECT id FROM users WHERE email LIKE 'load-tutor-%')")
	f.count(t, users, "SELECT count(*) FROM session_participant_blocks")
	if unexpected != 0 || consideredSlow != 0 || expectedConflicts != users/2 {
		t.Fatalf("unexpected responses %d, slower than two seconds %d, expected conflicts %d", unexpected, consideredSlow, expectedConflicts)
	}
}
