package bootstrap

import "testing"

func TestAuthenticationSettings(t *testing.T) {
	t.Setenv("OIDC_TRANSACTION_TTL", "5m")
	t.Setenv("OIDC_HTTP_TIMEOUT", "3s")
	t.Setenv("OIDC_POST_LOGIN_PATH", "/")
	t.Setenv("HTTP_ADDR", "127.0.0.1:8080")
	t.Setenv("OIDC_CLIENT_ID", "test-client")
	t.Setenv("OIDC_CLIENT_SECRET", "synthetic-test-secret")
	t.Setenv("OIDC_ISSUER_URL", "https://idp.example.test")
	for _, test := range []struct {
		name, mode, origin, passwordFlag, enabled  string
		secure, wantPasswords, wantOIDC, wantError bool
	}{
		{name: "production OIDC", mode: "production", origin: "https://app.example.test", passwordFlag: "false", enabled: "true", secure: true, wantOIDC: true},
		{name: "production rejects passwords", mode: "production", origin: "https://app.example.test", passwordFlag: "true", enabled: "true", secure: true, wantError: true},
		{name: "production requires OIDC", mode: "production", origin: "https://app.example.test", passwordFlag: "false", enabled: "false", secure: true, wantError: true},
		{name: "production requires HTTPS", mode: "production", origin: "http://localhost:5173", passwordFlag: "false", enabled: "true", wantError: true},
		{name: "development only when explicit", mode: "development", origin: "http://localhost:5173", passwordFlag: "true", enabled: "false", wantPasswords: true},
		{name: "local SSO", mode: "development", origin: "http://localhost:5173", passwordFlag: "false", enabled: "true", wantOIDC: true},
		{name: "development can't enable production origin", mode: "development", origin: "https://app.example.test", passwordFlag: "true", enabled: "false", secure: true, wantError: true},
		{name: "invalid mode", mode: "test", origin: "http://localhost:5173", passwordFlag: "true", enabled: "false", wantError: true},
		{name: "invalid password flag", mode: "development", origin: "http://localhost:5173", passwordFlag: "yes", enabled: "false", wantError: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Setenv("APP_ENV", test.mode)
			t.Setenv("DEVELOPMENT_PASSWORD_AUTH", test.passwordFlag)
			t.Setenv("OIDC_ENABLED", test.enabled)
			t.Setenv("OIDC_REDIRECT_URL", test.origin+"/api/v1/auth/oidc/callback")
			oidc, passwords, err := authenticationSettings(test.origin, test.secure)
			if (err != nil) != test.wantError || (oidc != nil) != test.wantOIDC || passwords != test.wantPasswords {
				t.Fatalf("OIDC enabled=%t, passwords=%t, error=%v", oidc != nil, passwords, err)
			}
		})
	}
	t.Run("development rejects wildcard listener", func(t *testing.T) {
		t.Setenv("APP_ENV", "development")
		t.Setenv("DEVELOPMENT_PASSWORD_AUTH", "true")
		t.Setenv("HTTP_ADDR", "0.0.0.0:8080")
		if _, _, err := authenticationSettings("http://localhost:5173", false); err == nil {
			t.Fatal("wildcard listener accepted")
		}
	})
}
