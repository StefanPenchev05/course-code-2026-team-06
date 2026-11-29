package integration_test

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	identityredis "github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/redis"
)

func TestDevelopmentAuthenticationRateLimit(t *testing.T) {
	isolatedRealtimeDatabase(t)
	f := newBookingFixture(t)
	f.auth.LimitDevelopmentAuth(identityredis.NewDevelopmentAuthLimiter(f.redis).Allow)
	check := func(path, from string, want int, attempt int) {
		t.Helper()
		request := httptest.NewRequest(http.MethodPost, "/api/v1/auth/"+path, nil)
		request.RemoteAddr = "192.0.2.222:23456"
		request.Header.Set("X-Forwarded-For", fmt.Sprintf("198.51.100.%d", attempt%200+1))
		request.Header.Set("Origin", from)
		response := httptest.NewRecorder()
		f.a.handler.ServeHTTP(response, request)
		if response.Code != want {
			t.Fatalf("%s at attempt %d returned %d, want %d", path, attempt, response.Code, want)
		}
		if want == http.StatusTooManyRequests && response.Header().Get("Retry-After") != "60" {
			t.Fatal("rate limited response missing retry budget")
		}
	}
	for i := range 5 {
		check("login", "https://foreign.example.test", http.StatusForbidden, i)
	}
	for i := range 240 {
		check("login", origin, http.StatusUnsupportedMediaType, i)
	}
	for _, path := range []string{"login", "register", "activate-coordinator"} {
		check(path, origin, http.StatusTooManyRequests, 240)
	}
}
