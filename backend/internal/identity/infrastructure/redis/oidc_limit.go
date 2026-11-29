package redis

import (
	"context"
	"time"

	"github.com/StefanPenchev05/course-code-2026-team-06/backend/internal/identity/domain"
	"github.com/redis/go-redis/v9"
)

// Bound both per-peer attempts and total saved transactions across API replicas.
// Ignore proxy headers: only the actual TCP peer is trusted by the HTTP adapter.
type AuthLimiter struct {
	client *redis.Client
	prefix string
	global int
	peer   int
}

func NewOIDCLimiter(client *redis.Client) *AuthLimiter {
	return &AuthLimiter{client: client, prefix: "tutti:identity:oidc-limit:", global: 120, peer: 10}
}

func NewDevelopmentAuthLimiter(client *redis.Client) *AuthLimiter {
	// Browser integration tests and all local browsers share the loopback peer.
	return &AuthLimiter{client: client, prefix: "tutti:identity:dev-auth-limit:", global: 300, peer: 240}
}

var limitAuthentication = redis.NewScript(`
local global=redis.call('INCR',KEYS[1])
if global==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end
if global>tonumber(ARGV[2]) then return 0 end
local peer=redis.call('INCR',KEYS[2])
if peer==1 then redis.call('PEXPIRE',KEYS[2],ARGV[1]) end
if peer>tonumber(ARGV[3]) then return 0 end
return 1
`)

func (s *AuthLimiter) Allow(ctx context.Context, peer string) (bool, error) {
	ok, err := limitAuthentication.Run(ctx, s.client, []string{s.prefix + "global", s.prefix + "peer:" + domain.OIDCHash(peer)}, time.Minute.Milliseconds(), s.global, s.peer).Int()
	return ok == 1, err
}
