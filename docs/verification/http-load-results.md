# HTTP performance evidence for NFR8

Measured on 29 November 2026 with the disposable PostgreSQL 17 and Redis 8.2
runner. The Go 1.24.3 API and load generator ran on a 12-CPU Apple Silicon
Mac (Mac14,10, 16 GiB RAM). Docker Desktop 28.3.2 reported 12 CPUs and
approximately 3.8 GiB of VM memory. PostgreSQL allowed 100 connections.
The test used one API process on loopback and its normal pgx connection pool.

```sh
TUTTI_HTTP_LOAD=1 bash backend/tests/integration/test_identity.sh -run '^TestHTTP200Users$'
```

The runner provisions 200 independently authenticated synthetic students and
10 workload tutors with eligible offerings and bookable windows. Ten bursts
start two seconds apart. Each burst releases 200 request goroutines with a
different group attempting to book. The full run makes 900 subject-filtered
tutor searches, 900 free-window queries and 200 booking POSTs. Booking pairs
compete for the same slot, with 100 independently contested starts. Redis
sessions are created before measurement. Timings include the HTTP response
body and exclude fixture setup and password hashing.

| Operation | Responses | Median ms | P95 ms | P99 ms | Max ms | Over 2 s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tutor search | 900 HTTP 200 | 92.57 | 201.62 | 203.88 | 205.40 | 0 |
| Availability | 900 HTTP 200 | 79.23 | 175.92 | 193.60 | 196.71 | 0 |
| Booking | 100 HTTP 201, 100 HTTP 409 | 61.17 | 138.34 | 160.50 | 172.85 | 0 |

The measured workload ran for 18.10 seconds and sustained 110.50 requests
per second including think time. The expected conflicts were 5% of all
requests and 50% of booking attempts. The unexpected error rate was 0%.
PostgreSQL recorded zero new deadlocks. The test verified that the 100 winning
requests held 200 participant reservations. All measured search and booking
responses met the two-second target in this environment.

The test covers short bursts on a small synthetic catalog and one host. A
deployment assessment still needs representative catalog sizes, native
production infrastructure, authentication traffic, WAN latency and a longer
load profile to characterize the database pool and worker capacity.
[Workload source](../../backend/tests/integration/http_load_test.go)
