package bootstrap

import (
	"errors"
	"net"
	"strconv"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/application"
	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/infrastructure/security"
)

func authenticationSettings(origin string, secure bool) (*application.OIDCConfig, bool, error) {
	mode := env("APP_ENV", "production")
	if mode != "production" && mode != "development" {
		return nil, false, errors.New("APP_ENV must be production or development")
	}
	passwords, err := strconv.ParseBool(env("DEVELOPMENT_PASSWORD_AUTH", "false"))
	if err != nil {
		return nil, false, errors.New("DEVELOPMENT_PASSWORD_AUTH must be a boolean")
	}
	if mode == "production" && (passwords || !secure) {
		return nil, false, errors.New("production requires HTTPS and DEVELOPMENT_PASSWORD_AUTH=false")
	}
	if mode == "development" {
		host, _, err := net.SplitHostPort(env("HTTP_ADDR", "127.0.0.1:8080"))
		if err != nil || secure || !net.ParseIP(host).IsLoopback() {
			return nil, false, errors.New("development requires a loopback HTTP_ADDR and loopback HTTP PUBLIC_ORIGIN")
		}
	}
	oidc, err := oidcSettings(origin)
	if err != nil {
		return nil, false, err
	}
	if oidc == nil && !passwords {
		return nil, false, errors.New("OIDC_ENABLED=true is required without development passwords")
	}
	return oidc, passwords, nil
}

func developmentPasswordHasher() (application.Passwords, error) {
	memory, err := number("ARGON2_MEMORY_KIB", "65536", 32)
	if err != nil {
		return nil, err
	}
	iterations, err := number("ARGON2_ITERATIONS", "3", 32)
	if err != nil {
		return nil, err
	}
	threads, err := number("ARGON2_THREADS", "2", 8)
	if err != nil {
		return nil, err
	}
	concurrency, err := number("ARGON2_CONCURRENCY", "2", 8)
	if err != nil {
		return nil, err
	}
	return security.NewPasswords(security.Cost{
		Memory: uint32(memory), Time: uint32(iterations), Threads: uint8(threads),
	}, int(concurrency))
}
