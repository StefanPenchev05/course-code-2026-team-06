# Identity and authentication

Issue #26 adds a transaction-bound Identity suspension-history read port, consumed
by Coordination's faculty-authorized account audit route. Verification submissions
and finalized reviews are protected from rewriting/deletion by migration 15;
resubmission creates a new attempt. See [audit preservation](audit-history.md) for
historical faculty access, legacy limits and the unresolved DPO retention gate.

Tutti uses OIDC sign-in and opaque Redis-backed application sessions. Student
enrollment, tutor authorization and coordinator faculty membership are
checked against PostgreSQL. The simulated Keycloak demo and trusted enrollment
operator workflow are documented below. Release authentication requires HTTPS
and OIDC. Password registration/login and coordinator activation are local
fixture paths.

## Local setup

Use Go 1.24 or later, Docker Compose, and the PostgreSQL-enabled `migrate` CLI. Copy `.env.example` to `.env` and set `UNIVERSITY_EMAIL_DOMAINS` to the university domains permitted to sign up. Use test domains in a disposable environment. The migrated database must contain the academic catalog and any university-provisioned coordinator records before those workflows can be used.

From the repository root:

```sh
cp -n .env.example .env
# For password fixtures only, set APP_ENV=development, DEVELOPMENT_PASSWORD_AUTH=true and UNIVERSITY_EMAIL_DOMAINS=example.test.
docker compose up -d --wait postgres redis
set -a
. ./.env
set +a
migrate -path backend/migrations -database "$DATABASE_URL" up
(cd backend && go run ./cmd/api)
```

| Setting | Default or requirement |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection URL. |
| `REDIS_URL` | `redis://127.0.0.1:6379/0`. Use an authenticated, isolated Redis instance for deployment. |
| `HTTP_ADDR` | `127.0.0.1:8080`. |
| `PUBLIC_ORIGIN` | `http://localhost:8080`. Set the exact browser origin. HTTPS enables a Secure `__Host-` cookie. Plain HTTP is accepted only for a loopback origin. |
| `UNIVERSITY_EMAIL_DOMAINS` | Required comma-separated allowlist. Domain matching is case-insensitive and exact. |
| `SESSION_TTL` | `8h`. Redis uses a fixed lifetime from login. |
| `ACTIVATION_TTL` | `24h`. |
| `ARGON2_MEMORY_KIB`, `ARGON2_ITERATIONS`, `ARGON2_THREADS` | `65536`, `3`, `2`. Stored hashes retain the parameters used to create them. |
| `ARGON2_CONCURRENCY` | `2`. Bounds the number of simultaneous password computations in one process. |

Serve the web client and API under the same public origin, for example through a reverse proxy. All writes require an exact `Origin` match, including login and logout. For local CLI requests, supply `Origin: http://localhost:8080`. Reads with an authenticated session use the cookie. JSON bodies need `Content-Type: application/json` and are limited to 16 KiB. The local Redis service is disposable and sessions are lost when it restarts.

## API

All paths are under `/api/v1`.

| Method and path | Request and result |
| --- | --- |
| `POST /auth/register` | `name`, `email`, `student_number`, `program_id`, `password`. Returns 201 with a verification ID and `PENDING`. |
| `POST /auth/login` | `email`, `password`. Returns 200, a safe profile and current permissions, and the opaque session cookie. |
| `POST /auth/logout` | Authenticated. Revokes the current Redis session and clears its cookie. Returns 204. |
| `GET /auth/me` | Authenticated. Returns profile, roles, verification status and available permissions. A rejected student also sees the rejection reason. |
| `POST /auth/resubmit-verification` | Authenticated rejected student. Send `name`, `email`, `student_number`, and `program_id`. Returns 201 with the new pending verification. |
| `POST /auth/activate-coordinator` | `token` and new `password`. Returns 204 on one-time activation. |
| `GET /coordinator/verifications` | Coordinator's pending queue. Optional `limit` (1–100, default 50) and `offset` (default 0). |
| `GET /coordinator/verifications/{id}` | Verification details from the coordinator's own faculty. |
| `POST /coordinator/verifications/{id}/approve` | Explicit approval after the coordinator checks university records. Returns 204. |
| `POST /coordinator/verifications/{id}/reject` | Non-empty `reason`. Returns 204. |

Passwords for registration and activation must be 12–256 bytes. Invalid credentials return a generic 401. Faculty-mismatched requests return 404, duplicate registration details or already-decided verifications return 409, and validation failures return 422. Authentication does not confer student permissions while verification is pending or rejected.

Authenticated profile responses (`GET /api/v1/auth/me` and successful legacy login) include `program_id` for users with a student role, including tutors and pending/rejected students. It comes from the current server-loaded student record and is omitted for coordinator-only accounts. A client can use it with `GET /api/v1/programs/{id}/subjects` to offer subjects in the student's program. It is a UI hint, not authorization: discovery/booking still enforce current membership server-side.

Client-disconnected operations that return `context.Canceled` (including wrapped errors) exit without an error JSON write or an error-level request-failure log only when the request context is also cancelled. Genuine server errors, independently cancelled operations on live requests, and timeouts retain their existing error behavior. The same narrow cancellation handling applies to Catalog and Tutoring handlers.

## Authorization and activation

The application layer owns workflow decisions. PostgreSQL transactions keep registration, resubmission, review, and password activation atomic. Coordinator queries derive faculty from the actor's current database assignment. Pending verification state is checked under a row lock before it can be decided. Resubmission keeps previous decisions and routes the new record using the selected program. The schema stores current registration details rather than snapshots. If the student moves to another faculty, the former faculty can see its old decision without seeing current registration details.

Redis stores the account ID under a key derived from the opaque cookie and automatically expires the key. The API loads current verification, roles, suspension and closure from PostgreSQL on protected requests. Future routes can compose `RequireAuthentication`, `RequireVerifiedStudent`, `RequireCoordinator`, `RequireFacultyAccess`, and `RequireSameOrigin`. Faculty middleware expects a lookup that derives the resource faculty on the server.

A trusted university provisioning process can call `application.Service.IssueActivation` with the pre-provisioned coordinator ID and an `ActivationMailer`. It stores a SHA-256 digest of a random token and hands the raw token to the mailer for that coordinator's stored address. The public activation route consumes the token and sets the password in one transaction. Once a password is set, other issued activation tokens cannot activate the account. An email delivery failure can be retried by issuing a new token. The PostgreSQL record from a failed delivery expires normally.

The integration tests supply a capture mailer. The [shared SMTP transport](workers.md) can be injected as the activation mailer by trusted provisioning. Activation sends directly and keeps raw tokens out of the durable notification outbox. Production still requires a trusted provisioning entry point, SMTP configuration, HTTPS, and deployment-level limits for public authentication requests.

## Suspension administration (FR19 / UC14, Issue #25)

The [Coordination workflow](coordination.md#suspension-and-reinstatement-fr19--uc14-issue-25)
provides `POST /api/v1/coordinator/users/{id}/suspend` and `/reinstate`, each with a
required `reason`. Identity's published `SuspensionAccounts` capability (`LockAdministration`, `Suspend`, `Reinstate`) owns the
locked account state, student membership and existing `user_suspension_history`;
Catalog resolves the current home faculty in the same transaction. Coordinator-only
targets without student membership have no academic home faculty and return 404.

Suspension is account-wide and has no automatic expiry. Existing login cookies and
fresh logins fail while the account is suspended because authentication reloads
PostgreSQL on every protected request. No Redis role cache or revocation index is
added. Reinstatement allows an unexpired/unrevoked cookie to resume only the roles
it currently qualifies for. Verification, tutor approvals, withdrawn offerings,
closure and previous cancellations remain independent; nothing is automatically
restored. Closed accounts and repeated transitions return conflict.

Account decisions retain actor, home faculty, both suspension states, trimmed reason
and server timestamp. Reinstatement retains last suspension metadata and appends
its own reason rather than overwriting previous evidence. Migration 14 protects the
existing history from UPDATE/DELETE/TRUNCATE and validates new reasons without
rewriting legacy rows. The account, all future session cancellations, histories and
generic outbox notices share one PostgreSQL transaction. Public profiles and logs
do not expose administrative reasons. Apply migration 14 before updated binaries;
see [database migration ordering](../database/implementation.md#suspension-administration-transaction-contract).

## Tests

```sh
(cd backend && go test ./...)
backend/tests/integration/test_identity.sh
python3 backend/tests/integration/test_schema.py
```

The Identity integration runner starts isolated PostgreSQL and Redis containers, applies all existing migrations, and tests the HTTP routes and persistence. The plain Go test command runs the unit tests and skips the service-backed test unless its test connection variables are present.

## Current OIDC authentication contract (#65)

When `OIDC_ENABLED=true`, login/callback now establish the existing opaque Redis
session **only for an already linked eligible account**. [Stage 3B below](#oidc-stage-3b-authenticated-tutti-sessions)
is the current integration contract; Stage 1/2/3A sections describe its reusable
components and earlier milestones. This remains simulated development OIDC with
Keycloak, not official university authentication. Formal requirement changes
remain #70; legacy password retirement remains #67.

## OIDC Stage 1: login initiation (Issue #65)

The optional `GET /api/v1/auth/oidc/login` endpoint now initiates authentication against the [local Keycloak demo](../guides/sso-demo.md). **Stage 1 initiates the flow; [Stage 2 below](#oidc-stage-2-callback-and-verified-provider-identity) now handles the callback, exchange and ID-token verification.** Stage 3A adds the internal persistent binding described below; Stage 3B now integrates account resolution and application-session creation for prelinked accounts. Automatic account creation remains unsupported. Existing password routes, activation, verification, faculty checks and Redis application sessions remain unchanged. Synthetic Keycloak identity is never evidence of enrollment or a source of Tutti privileges.

Start the Keycloak provider as documented, load the existing API/database/Redis environment, then export the following into the **Go API shell**:

```sh
export PUBLIC_ORIGIN=http://localhost:8080
export OIDC_ENABLED=true
export OIDC_ISSUER_URL=http://localhost:8180/realms/tutti-demo
export OIDC_CLIENT_ID=tutti-backend
export OIDC_REDIRECT_URL=http://localhost:8080/api/v1/auth/oidc/callback
export OIDC_TRANSACTION_TTL=5m
export OIDC_HTTP_TIMEOUT=3s
export OIDC_POST_LOGIN_PATH=/
# After privately loading your local Keycloak secret into this shell:
export OIDC_CLIENT_SECRET="$TUTTI_OIDC_CLIENT_SECRET"
(cd backend && go run ./cmd/api)
```

PowerShell uses `$env:OIDC_ENABLED = 'true'` and the corresponding `$env:NAME = 'value'` assignments. Compose's `.env.sso` configures Keycloak; it does not automatically export these Go variables. Stage 2 requires `OIDC_CLIENT_SECRET`, privately supplied with exactly the value configured as Keycloak’s `TUTTI_OIDC_CLIENT_SECRET`. For PowerShell use `$env:OIDC_CLIENT_SECRET = $env:TUTTI_OIDC_CLIENT_SECRET` after privately loading it. A missing secret fails startup; never put it into frontend configuration, screenshots or logs.

`OIDC_ENABLED` defaults to false, leaving the new route unregistered (404). With it enabled, issuer/client/callback/client-secret configuration is required. TTL defaults to five minutes and must be whole seconds between one and ten minutes. Invalid settings fail startup. The callback must exactly equal `PUBLIC_ORIGIN + /api/v1/auth/oidc/callback`; no caller-controlled return URL is accepted. HTTP is permitted only for literal loopback/localhost development URLs; an HTTPS app requires an HTTPS issuer. Keep browser, host Go process and issuer on the same hostname contract from the demo guide. Normal bridged Go containers cannot use host `localhost` unchanged.

The Docker demo sets `OIDC_PROMPT_LOGIN=true`. Each new authorization request asks Keycloak to authenticate the user again, including after a local Tutti logout. The Docker frontend sends the browser to the demo realm’s logout confirmation after Tutti logout succeeds. Confirming ends the current Keycloak browser session and redirects to the demo’s registered `/login` URL. Other environments default to local Tutti logout and the provider’s normal SSO behavior.

The provider adapter uses `coreos/go-oidc` discovery with exact issuer checking, rejects discovery redirects, and requires advertised Authorization Code and S256 support. The discovered authorization endpoint must be a query-free URL on the configured issuer's origin, an intentional restriction compatible with this Keycloak deployment. It validates discovery at startup and refreshes it on each initiation using `OIDC_HTTP_TIMEOUT` (default three seconds, validated whole seconds from 1–10). An unavailable/invalid provider prevents initiation; no issuer-check bypass or fallback to an untrusted endpoint is used. A failure of Redis also returns generic `503` without a new cookie or redirect. Enabling OIDC makes successful discovery a startup dependency; disabling it preserves legacy startup behavior.

On successful initiation the endpoint returns `302` to the discovered authorization endpoint, containing `client_id`, fixed `redirect_uri`, `response_type=code`, `scope=openid profile email`, random `state`, random `nonce`, `code_challenge` and `code_challenge_method=S256`. It never returns a PKCE verifier or client secret. `golang.org/x/oauth2` implements PKCE generation/challenge and authorization URL encoding. Library versions are pinned to versions compatible with the existing Go 1.24 module; no toolchain upgrade is needed. Stage 2 adds ID-token verification using the already installed OIDC library.

### Browser binding and short-lived storage

- **State:** 32 cryptographically random bytes, encoded base64url. Correlates a future response to this attempt; Redis keys use only its SHA-256 digest: `tutti:identity:oidc:<digest>`.
- **PKCE:** a fresh library-generated verifier remains only server-side in Redis; its S256 challenge travels to Keycloak. Stage 2 supplies the verifier during code exchange.
- **Nonce:** an independent 32-byte random value, stored with the transaction and sent to the provider. Stage 2 validates the ID token’s nonce. A nonce necessarily appears in the protocol authorization URL; it is never written to application logs. Proxies/observability must also redact auth/callback query strings and avoid recording redirect headers.
- **Browser binding:** another independent 32-byte random value is sent only in an HttpOnly, host-only, SameSite=Lax cookie, `tutti_oidc_tx` for loopback HTTP or `__Host-tutti_oidc_tx` for HTTPS. It has path `/`, lifetime matching the transaction, and Secure on HTTPS. Redis stores only its SHA-256 digest, not the raw cookie.

Records contain the binding digest, verifier, nonce and absolute expiry. Redis `SET NX` prevents collisions/overwrite and sets an actual TTL. They use a separate namespace from `tutti:identity:session:*` and contain no authenticated user or roles. Redis is trusted secret storage: keep it private, restrict administrative access and use the existing `rediss://` configuration when transport encryption is needed. These values are not encrypted independently inside Redis; cookie binding/state are hashed, while the verifier and nonce must remain recoverable for the future exchange/validation. No state, cookie, verifier, nonce, provider response body or client secret is logged by this implementation.

An internal transaction-store `Consume(state, browserBinding)` primitive atomically compares the binding digest and deletes a matching record using Redis Lua. Missing, expired, malformed and already-consumed states fail closed; a wrong browser cannot consume another attempt. Explicit stored expiry is checked as well. **Stage 2 now uses this storage primitive:** it validates callback input, requires this cookie and calls Consume exactly once before exchanging a code. Merely reading a Redis record in a future callback would not provide replay protection.

Each new attempt replaces the one binding cookie, making earlier attempts in that browser unusable; unconsumed records expire automatically. This deliberately supports one outstanding attempt per browser instead of unbounded cookies. SameSite=Lax supports the planned top-level GET callback; no form-post callback is implemented. Loopback HTTP cookies lack Secure by necessity and are for synthetic development only. Cross-origin initiations carrying an explicit foreign `Origin`, or browser `Sec-Fetch-Site: cross-site`, are rejected. Ordinary address-bar/same-origin navigation without Origin is allowed. Query parameters (including return URLs) are rejected with 400; HEAD does not create transactions. Responses use `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. Add the broader authentication abuse controls under #38; Stage 1 does not introduce a separate generic rate limiter.

### Initiation verification

Tests include mock discovery/authorization metadata, issuer mismatch, unsafe endpoints, absent S256/code support, provider outage, random-value independence, matching PKCE/nonce, cookie attributes, forbidden origins/query redirects, safe errors/log redaction and legacy-route regression checks. The existing service-backed runner also verifies real Redis TTL expiration, wrong-browser denial, atomic replay prevention under eight concurrent consumers, and the HTTP initiation→mock discovery→Redis correlation path. The enabled callback now returns 400 for missing/invalid input, and successful protocol verification is tested separately below.

```sh
(cd backend && go test -race ./...)
(cd backend && go vet ./... && go build ./...)
bash backend/tests/integration/test_identity.sh -race
```

Stage 2 is described below. Stage 3A provides persistent internal binding; Stage 3B must integrate callback account resolution and separately authorized application-session creation. Do not enable user creation, role elevation, email-based linking or legacy-password retirement implicitly. Issue #65 as a whole is not complete from protocol verification alone.

## OIDC Stage 2: callback and verified provider identity

`GET /api/v1/auth/oidc/callback` is registered alongside initiation only when `OIDC_ENABLED=true`. It accepts a normal IdP top-level redirect without requiring Origin or rejecting cross-site fetch metadata. SameSite=Lax cookies, state and browser binding provide correlation; no domain/email/role claim grants application permissions.

The handler strictly parses a bounded query (8 KiB total, 4 KiB per value), rejects duplicate parameters, bad encoding, control characters, unknown parameters, invalid/missing state, missing/empty code, simultaneous code/error and duplicate/missing browser cookies. It accepts standard `session_state`, `iss`, `error_description` and `error_uri` parameters but never fetches or reflects provider error URLs/descriptions. An `iss` response parameter, when supplied, must match the configured issuer. Only GET is accepted; HEAD does not consume a transaction.

The application `OIDCCallback.Complete(ctx, OIDCResponse, browserBinding)` calls the existing atomic Redis Consume operation before any network exchange. Wrong-browser, missing, expired and replayed state fail closed. A wrong-browser or malformed request never consumes the valid transaction or clears another outstanding attempt's cookie. After a matching valid transaction is consumed, the handler clears exactly the temporary cookie (same name/path/host/Secure/HttpOnly/SameSite settings), including on provider denial, exchange failure or rejected ID token. Expired/missing transactions are not treated as matches; their cookies naturally expire. A consumed attempt cannot be retried: the user must start login again.

The confidential exchange uses `golang.org/x/oauth2` with the original PKCE verifier, exact registered callback and HTTP Basic client authentication. Authentication style is fixed to avoid automatic credential-method probing/retries. Discovery, token and JWKS HTTP calls use a three-second timeout and reject HTTP redirects; request cancellation is respected. Token and JWKS endpoints must be valid URLs on the exact configured issuer origin, preventing accidental client-secret disclosure to a different host. Discovery is checked at startup; the verified startup provider/JWKS endpoint is retained for exchange and verification. Signing-key rotation at that JWKS URL uses the library's cached key set and refresh-on-unknown-key behavior. Endpoint/issuer changes require a deliberate configuration update/restart.

A valid token response must contain a nonempty access token, explicit Bearer token type and a bounded string ID token. Tokens remain request-local and are never persisted or returned. OIDC verification uses `coreos/go-oidc` with signature, issuer, audience and expiration checks enabled, and an explicit **RS256-only** signing policy matching the demo realm. The adapter additionally enforces:

- Exact issuer equality and a nonblank subject of at most 255 bytes, retained unchanged as an opaque identifier.
- Required `iat`, future-issued/not-before skew limited to 60 seconds, expiry strictly in the future and later than issuance, and sensible `nbf`/expiry ordering. This is stricter than the library's default five-minute `nbf` leeway.
- The retained nonce, using constant-time comparison.
- `azp` equal to this client whenever supplied and mandatory for multiple audiences. No additional audiences have been approved, so an audience other than this client is rejected even with matching `azp`; multi-resource audience support would need an explicit future trust policy.
- JOSE `typ`, when supplied, must be `JWT`; Keycloak's payload `typ`, when supplied, must be `ID`. Access-token types are rejected. OIDC does not require these optional type fields, so their absence alone does not fail a valid ID token. The `id_token` response field, signature, nonce and other checks remain mandatory.
- An optional `at_hash` must match the returned access token.

Provider-denied or invalid authentication returns generic 401; malformed/unmatched correlation returns 400; Redis/discovery/token-transport failure returns generic 503. No provider body, raw error, token, subject, code, state, nonce, verifier or secret is included in response/log messages. Responses use no-store and no-referrer and never redirect to an error-supplied URL. The protocol necessarily brings code/state in the callback URL: failed callback responses do not erase browser history. Configure proxies/access logs to redact query strings and response cookies; Successful callbacks now finish with the fixed safe Stage 3B post-login redirect. Nothing is written to localStorage/sessionStorage.

Successful protocol verification returns a trusted `domain.VerifiedIdentity{Issuer,
Subject}` to the application orchestrator, never JSON to the browser. The former
Stage 2 `oidc_identity_verified` development JSON has been replaced by Stage 3B's
session cookie and `303` redirect. The reusable `OIDCCallback.Complete` still
performs only protocol verification and single-use transaction consumption;
`OIDCAuthentication.Complete` composes it with the reader capability and existing
Identity session service. No account is implicitly created or linked.

### Stage 2 verification

Mock-provider tests use test RSA signing keys and cover valid exchange/callback, client authentication/PKCE/redirect matching, missing/invalid responses, claim/signature/type/algorithm rejection, issuer/audience/authorized-party/nonce/time checks, key rotation, provider denial, transport failure/cancellation, strict parameter/cookie parsing, privacy and single-use concurrency. The service-backed suite combines actual Redis with HTTP initiation/callback and a signed mock provider; exactly one concurrent callback succeeds, creates a fresh Tutti session and revokes the prior browser session. Existing authentication and cancellation regressions remain in the suite.

Use the Go and integration commands above. For local Keycloak, configure the exact callback/client secret, create only a synthetic user as in the [demo guide](../guides/sso-demo.md), start the API, then navigate to `/api/v1/auth/oidc/login` in the same browser. An explicitly prelinked eligible identity now receives a Tutti session; unknown identities get generic 401. See the repeatable real-browser test in Stage 3B. This is not real Uni.lu identity or academic verification.

## OIDC Stage 3A: persistent identity binding

Migration [000016](../../backend/migrations/000016_oidc_identities.up.sql) adds `oidc_identities` with UUID `id`, `user_id`, exact `issuer`, exact `subject` and server-generated `created_at`. Unique constraints enforce `(issuer, subject)` and one binding per user for the single-provider MVP. C collation makes comparison byte-exact and case-sensitive. A restrictive foreign key preserves account referential integrity without cascade deletion. Bounded, nonempty values are checked in SQL, with trusted issuer/UTF-8/control-character validation in the application. No token, password, assertion, email, name, role or academic claim is stored in this table.

`issuer + subject` is the stable identity key. Subject strings are opaque and retained unchanged. Names/emails can change, be recycled or be unverified; matching either to an account does not prove ownership. Neither this resolver nor provisioner accepts email, student number or Keycloak roles as linking inputs.

### Resolution capability

`application.NewOIDCIdentityResolver(reader OIDCIdentityReader, trustedIssuer)` validates the configured trusted issuer using the same HTTPS/loopback policy as OIDC. `ResolveOIDCIdentity(ctx, domain.VerifiedIdentity)` accepts **only a server-side identity already verified by Stage 2**, rejects an incoming issuer different from that configuration, and performs an exact pair lookup. Do not deserialize `VerifiedIdentity` from a browser as proof of authentication: the Go type is a trusted internal contract, not a cryptographic certificate.

`postgres.Repository.LookupOIDCIdentity` uses a read-only repeatable-read transaction to read the mapping and existing Identity `readPrincipal` projection from one snapshot. It does not rewrite mapping timestamps or any account data. Returned roles, academic program, verification, active tutor profile, faculty, suspension and closure are current PostgreSQL authority, independent of IdP claims. An active pending/rejected student can be resolved, matching existing login behavior, but `VerifiedStudent()` and `CanTutor()` remain false. An inactive tutor profile does not grant tutor privileges. Coordinator authority comes only from Tutti's coordinator row. Suspended, closed or roleless accounts return `ErrForbidden` with an empty principal.

Unknown exact pairs return `domain.ErrOIDCIdentityUnlinked` (also matching `ErrNotFound`), not a newly registered account. Invalid fields/untrusted issuers return `ErrInvalid`; database/cancellation failures remain errors and never become an authenticated principal. Resolution is a point-in-time result, not a durable authorization grant. Stage 3B session establishment rechecks account eligibility at its authorization boundary; existing protected requests must continue reloading current permissions.

### Trusted provisioning capability

`application.NewTrustedOIDCProvisioner(writer OIDCIdentityWriter, trustedIssuer)` exposes `LinkOIDCIdentity(ctx, existingUserID, verifiedIdentity)` to trusted **internal setup only**. It is deliberately a separate capability from the resolver. No HTTP endpoint, public administrator route, CLI, account-linking screen or callback-selected user ID is added. The current Stage 3B callback uses the resolver and establishes sessions; the provisioning writer remains unavailable to callbacks and browsers.

Trusted linking requires two proofs. The operator independently verifies the
provider’s stable subject and verifies which Tutti account that subject is
authorized to use. The [operator command](#sso-only-startup-and-trusted-account-provisioning)
takes the exact account UUID and subject from that verified record. The callback
receives only the resolver and cannot provision or reassign bindings.

The PostgreSQL writer locks the target `users` row with `FOR NO KEY UPDATE`, consistent with Identity suspension/program-change locking, and rechecks the existing principal **inside** the transaction. It allows an existing active student (including restricted pending/rejected students) or an active coordinator, and rejects missing, suspended, closed and roleless accounts. It writes only the new mapping; it never changes credentials, verification, academic data, profiles, offerings, roles or history.

`INSERT ... ON CONFLICT DO NOTHING` plus both unique constraints resolves concurrent identity/account collisions. After a conflict, only an already-existing **exact same pair and account** succeeds idempotently. Its original row ID/creation timestamp remain unchanged. A pair already attached to another account, or an account already attached to another pair, returns `ErrConflict`; nothing is reassigned. Unknown targets return `ErrNotFound`. SQL failures roll the transaction back, and an account-status change that obtains the account lock first is rechecked before any insert. There is no relink/unlink/update/delete capability or automatic reactivation.

A trusted composition root or test fixture can construct the two capabilities without changing Identity's existing service:

```go
repository := postgres.New(pool)
resolver, err := application.NewOIDCIdentityResolver(repository, configuredIssuer)
// Give only resolver to future authenticated callback orchestration.

provisioner, err := application.NewTrustedOIDCProvisioner(repository, configuredIssuer)
// Give provisioner only to explicitly trusted setup; never public HTTP input.
```

These capabilities do not need Redis, a session store or password service. Constructors alone perform no binding/database writes. Stage 3A does not add a production provisioning entry point or automatically wire the resolver into the callback.

### Migration, reset and recovery

Apply migration 16 before code begins using persistent bindings. It is additive and leaves all existing accounts, authorization rows and historical evidence unchanged. The [down migration](../../backend/migrations/000016_oidc_identities.down.sql) drops only an **empty** mapping table and refuses to silently remove populated login associations. Production rollback/retirement of populated bindings requires an explicit reviewed plan, not forced deletion; migration privileges should remain separate from ordinary runtime access. On disposable databases, tests remove only their own synthetic mappings before testing rollback/reapply.

Resetting the demo Keycloak realm can generate new subjects/signing keys. The same issuer/name/email does not make a new subject the old user: it remains unlinked. A changed issuer similarly creates a different identity key. Preserve current bindings and require an approved, trusted reconciliation/recovery workflow; neither email-based relinking nor overwrite-on-conflict is provided here. Do not reset a shared IdP assuming Tutti accounts will reconnect automatically.

### Stage 3B handoff and verification

After successful `OIDCCallback.Complete`, Stage 3B calls `resolver.ResolveOIDCIdentity(ctx, result.Identity)` before any application authentication decision. It must handle unlinked and disabled users safely, preserve pending/rejected restrictions, and establish sessions only through a separately authorized Identity workflow with fresh account checks. Unknown identities must not trigger implicit registration or email matching. The Stage 3A resolver/provisioner components by themselves create no Redis session or cookie; Stage 3B composes them into the integrated callback. Session creation and fixed post-login redirects are now implemented in Stage 3B. Browser account linking/onboarding remains #66/#68 work.

Application tests cover trusted issuer/field validation, unknown/failure handling and unchanged principal permissions. Real PostgreSQL tests cover both unique constraints under concurrent attempts, exact idempotence, mutable email/name, disabled accounts, existing student/tutor/coordinator state, account-close races and rollback after insert failure. Binding-only test snapshots verify no changes to existing user/role/qualification/session/feedback/history records and no Redis application sessions from provisioning/resolution alone. The schema runner checks migration 16 up/down/reapply, uniqueness, restrictive FK, existing-data preservation and its populated-table rollback guard on a disposable database.

Stage 3A verification on 2026-11-23: `go test -race ./...`, `go vet ./...` and `go build ./...` passed from `backend`; `bash backend/tests/integration/test_identity.sh -race` and `python3 backend/tests/integration/test_schema.py` passed from the repository root. The schema runner verified all 34 tables, migration 16 up/down/reapply and its populated-table guard. The service-backed suite skipped only the unrelated opt-in worker-container and live university SMTP probes. No production migration or live IdP provisioning was performed for Stage 3A; Stage 2 cryptography and its existing callback behavior were preserved and covered by regression tests.

## Realtime account access (#88)

Migration 18 captures existing verification, membership/program, coordinator
assignment, tutor role, suspension/reinstatement and closure changes. The outbox
retains the affected account only as a private routing target; public
`account.access_changed` has no `entityId`. Only that account is a candidate;
coordinator reviews use separate scoped case events. Changed permissions can
close the socket before any final event. The existing 15-second revalidation
interval, 3-second check budget and per-event checks are unchanged. Reconnect
must refetch `/api/v1/auth/me` and authorized visible data. See [realtime
delivery](realtime-delivery.md). No new account/SSO/program administration API
is introduced.


## OIDC Stage 3B: authenticated Tutti sessions

### Application and session lifecycle

`OIDCAuthentication` composes the existing `OIDCCallback`, the narrow
`OIDCResolver` reader and Identity `Service`. No provisioning writer is injected
into the callback. After verified `(issuer, subject)` resolution, it re-reads the
current Principal immediately before issuing a session. Pending/rejected students
can authenticate with restricted privileges, just as with legacy login. Inactive,
suspended, closed, roleless, unknown or conflicting identities never gain access.
No email, grade, Keycloak role or verified-email claim grants application authority.

A fresh 32-byte cryptographic opaque token is created. The existing Redis session
adapter atomically `SET NX`s its SHA-256-derived key and revokes the previous
application session key with one Lua script. A collision cannot overwrite a session
or revoke the preceding one. Only a successful rotation returns an application
cookie. Redis stores only the Tutti user UUID, under `tutti:identity:session:*`,
with the existing fixed `SESSION_TTL` (default 8 hours). Reauthentication starts a
fresh lifetime; ordinary requests do not extend expiry. Provider tokens remain
request-local and are neither persisted nor returned to the browser.

Redis and PostgreSQL are separate stores: there is no distributed transaction.
The eligibility recheck is point-in-time; middleware reloads current PostgreSQL
authorization on **every** protected request, so a concurrent/later suspension or
faculty/role change cannot confer stale access. A lost Redis acknowledgement can
leave an inaccessible token until TTL or revoke the old session without returning
a new cookie; it never causes a successful callback response on failure. No
automatic retry uses an already-consumed transaction. Start login again.

### HTTP, cookies and safe destinations

| Endpoint | Current behavior |
| --- | --- |
| `GET /api/v1/auth/oidc/login` | Public initiation; 302 to discovered provider, short-lived HttpOnly binding cookie. Rejects queries/return URLs (400), explicit foreign origins/cross-site initiation (403), rate excess (429) and provider/Redis unavailability (503). |
| `GET /api/v1/auth/oidc/callback` | Public IdP navigation with exactly one state and code **or** error, and exactly one temporary cookie. Matching transactions are consumed once; successful authentication sets the existing application cookie, clears the temporary cookie and redirects 303 to `OIDC_POST_LOGIN_PATH`. |
| `GET /api/v1/auth/me` | Existing protected profile/permissions, loaded from current PostgreSQL state using the Redis opaque session. |
| `POST /api/v1/auth/logout` | Existing authenticated, exact-Origin-protected local logout; revokes Redis session and clears application cookie (204). It does not log out the Keycloak browser session. |

Callback errors are generic: 400 malformed/wrong-browser/expired/replayed state;
401 provider denial, rejected token, unknown/conflicting identity; 403 ineligible
account; 503 transaction-store, lookup or session-persistence failure. No provider
bodies, identity claims, token, code, state, nonce or secret appear in errors/logs.
Matching consumed transactions clear only their temporary cookie, including later
failures. Malformed/unmatched callbacks leave another valid attempt untouched.
Failed OIDC never invokes legacy login; an independent existing session is not a
fallback. Callback/initiation responses use no-store and no-referrer.

Application cookies reuse `tutti_session` on loopback HTTP and
`__Host-tutti_session` on HTTPS: HttpOnly, SameSite=Lax, path `/`, no Domain,
Secure on HTTPS, Max-Age equal to `SESSION_TTL`. Duplicate application cookies in a
callback are rejected before consumption. Login and callback destinations cannot
come from caller query parameters. `OIDC_POST_LOGIN_PATH` defaults to `/` and must
be a fixed same-origin path of at most 512 ASCII letters/digits, `/`, `_` or `-`;
`//`, URLs, encoded slashes, query strings, fragments and controls are rejected at
startup. Serve the real frontend under `PUBLIC_ORIGIN` when using `/`; a standalone
API does not serve a React homepage. #68 owns the frontend SSO button/outcome UX.

`OIDC_HTTP_TIMEOUT` controls discovery, token and JWKS requests (1–10 whole seconds,
default 3s). It does not weaken existing REST server deadlines. The existing
RS256-only verification policy and key-rotation handling remain enabled. HTTPS is
required outside the explicit loopback development exception.

### Initiation resource limits

No general HTTP rate limiter existed. OIDC initiation now uses a shared Redis
fixed-window budget: at most 10 attempts per actual TCP peer per minute, plus 120
attempts globally per minute. Forwarded-IP headers are deliberately ignored until
an approved trusted-proxy policy exists. Behind a proxy/NAT the peer budget is
shared; deployment tuning/proxy trust belongs to operational/security follow-up.
All limiter keys expire after a minute, peer keys use digests, and the global gate
bounds new peer keys. 429 includes `Retry-After: 60`; a failed limiter returns 503
without provider work or a new transaction/cookie.

### Provisioning and repeatable tests

There is no public linking API or automatic registration. Reuse the existing
`TrustedOIDCProvisioner` only from trusted internal setup after establishing
ownership of an existing Tutti account and the exact provider subject. #66 owns
full migration/reconciliation; #67 owns password retirement; #68 owns React UX;
#69 owns the broader threat model and release security review. This task does not
claim official Uni.lu enrollment/authentication or revise D01/FR1/FR23 (#70).

```sh
(cd backend && go test -race ./... && go vet ./... && go build ./...)
bash backend/tests/integration/test_identity.sh -race
# Requires npm ci and Chromium in frontend/ (npx playwright install chromium).
# Uses port 8180 exclusively; refuses an existing provider there.
python3 backend/tests/integration/test_oidc_keycloak.py
```

The opt-in Python runner starts only a disposable Keycloak project, then reuses
the PostgreSQL/Redis integration runner and all current migrations. The Go test
provisions synthetic provider users through the owned realm's admin API, binds
five accounts through `TrustedOIDCProvisioner`, and runs the **actual production
bootstrap** on an available loopback port. Only that disposable client's exact
callback/origin are changed to the test port; the committed localhost:8080
contract and issuer verification remain intact. The configured success path for
this API-only smoke is `/api/v1/auth/me`, not a claim of React SSO integration.

The browser helper reuses the installed frontend Playwright dependency, signs into
Keycloak through its real form, verifies cookies/profile/protected APIs, previous
session revocation, local logout, pending/coordinator restrictions, cross-faculty denial, suspension of an existing
SSO session and rejection of unknown/suspended identities. It records no screenshots, traces, raw tokens or
passwords. Disposable services, database, volume and network are cleaned afterward.
The standard Go runner skips this opt-in test; run the explicit command above for
actual Keycloak/browser evidence. See the [#65 handoff](../verification/oidc-authentication-verification.md) and [OpenAPI contract](../openapi/identity-oidc.yaml)
for the final commands, results, acceptance matrix and remaining integration work.

## SSO-only startup and trusted account provisioning

`APP_ENV` defaults to `production`. Production requires an HTTPS
`PUBLIC_ORIGIN`, `OIDC_ENABLED=true`, an HTTPS issuer, a client ID and secret,
and a redirect URL exactly equal to `PUBLIC_ORIGIN` plus
`/api/v1/auth/oidc/callback`. At startup the API validates the configuration
and discovers the configured provider. Deploy the API behind an HTTPS ingress
that redirects HTTP, forwards the original Origin, keeps callback query
strings out of request logs, and uses a protected upstream route. The local
Docker demo verifies the simulated provider path. Institutional provider
settings and approval are tracked in #46 and #65–#70.

The `/auth/login`, `/auth/register` and `/auth/activate-coordinator` paths
return HTTP 404 in SSO-only mode. SSO sessions use a dedicated Redis key space
bound to the configured issuer and public origin. Switching from the legacy
session key space requires a fresh sign-in. Logout revokes the Tutti session
and clears its cookie. The provider’s browser session has its own lifecycle.
Keep Redis isolated between deployments.

Local password fixtures require `APP_ENV=development` and
`DEVELOPMENT_PASSWORD_AUTH=true`, a loopback HTTP origin and a literal
loopback listener. Set those flags only in disposable development or test
configurations. Both local password and OIDC initiation check the actual TCP
peer and enforce shared Redis budgets. OIDC allows 10 attempts per peer and
120 globally per minute. Loopback password routes allow 240 per peer and
300 globally per minute to support automated fixture setup. Origin is checked
before the password budget is charged. The app trusts the reverse proxy’s
TCP peer as seen by the Go process, so a shared ingress can exhaust the
per-peer budget collectively. Apply the infrastructure’s client-aware limits
at ingress and review expected traffic during rollout.

Only a trusted account operator may run `oidc-provision`. Independently verify
the stable subject under the configured issuer and the intended Tutti account or
enrollment record. Use protected operator database credentials and a restricted
input file. Store supporting evidence in the authorized records system. Choose
one command and supply the corresponding JSON fields.

```sh
go -C backend run ./cmd/oidc-provision --verified-record link < verified-link.json
go -C backend run ./cmd/oidc-provision --verified-record student < verified-student.json
```

- `link` takes `user_id` and `subject`. Keep an existing coordinator assignment,
  student approval or tutor qualification by linking the verified identity to
  the exact pre-provisioned account ID.
- `student` takes `subject`, `name`, `email`, `student_number` and
  `program_id`. Account, issuer/subject binding and pending faculty verification
  commit together. The new student can sign in to view their status. Faculty
  coordinator approval is still required before they can use tutoring.

Email and student-number collisions fail the transaction. Corrections to
ownership and issuer/subject recovery require separate verified administration.
The legacy hashes and activation rows remain stored for controlled migration.
Retire them under an approved rollout and retention plan.

## Verified academic program changes

An operator with a named, authorized PostgreSQL login can record a verified
within-faculty enrollment change. Use the university enrollment record to
verify the student, the old and new program IDs, and the approval reference.
Keep student evidence outside the change JSON. Supply only these fields:
`student_id`, `expected_program_id`, `new_program_id`, `record_reference`.

```sh
go -C backend run ./cmd/program-change --verified-record < enrollment-change.json
```

Use separate restricted database roles for the operator and API in production.
Grant the operator the permissions needed for the student/program locks,
tutor-offering reconciliation and inserts in `student_program_history`.
Withhold permission to insert program history from the API role. The API
registers no program-change endpoint and coordinator credentials confer no
operator capability. History records the database login and evidence
reference. A rerun with the same student, programs and reference is
idempotent. A stale program or reused reference for a different change fails.
Cross-faculty transfers remain blocked pending an approved authority and
evidence workflow under #74.
