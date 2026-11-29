package main

import "testing"

func TestSeedRequiresExplicitLocalTarget(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	if err := run(false, false); err == nil {
		t.Fatal("seed ran without explicit local confirmation")
	}
	for _, target := range []string{"", "://invalid", "postgres://localhost/development", "postgres://user:secret@production.example/tutti"} {
		t.Run(target, func(t *testing.T) {
			t.Setenv("DATABASE_URL", target)
			t.Setenv("DEMO_PASSWORD", "LocalDemoPassword!")
			if err := run(true, false); err == nil {
				t.Fatal("unsafe target accepted")
			}
		})
	}
}

func TestSeedRequiresPassword(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "postgres://localhost/tutti_demo")
	for _, password := range []string{"", "short"} {
		t.Setenv("DEMO_PASSWORD", password)
		if err := run(true, false); err == nil {
			t.Fatal("missing or weak demo password accepted")
		}
	}
}
