"""Sample the local rebuild's private health endpoints or exercise Redis recovery."""

import argparse
from datetime import datetime, timezone
import json
from time import monotonic, sleep
import subprocess
from urllib.error import HTTPError, URLError
from urllib.request import urlopen


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def probe(path):
    start = monotonic()
    try:
        with urlopen("http://127.0.0.1:19091/" + path, timeout=2) as response:
            status = response.status
    except HTTPError as error:
        status = error.code
    except (URLError, TimeoutError):
        status = None
    return {"http": status, "latency_ms": round((monotonic() - start) * 1000, 1)}


def sample():
    row = {"at": timestamp(), "liveness": probe("livez"), "readiness": probe("readyz")}
    print(json.dumps(row), flush=True)
    return row["readiness"]["http"]


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True, timeout=15).strip()


def owned_container(service):
    name = "tutti-rebuild-" + service + "-1"
    labels = json.loads(docker("inspect", "-f", "{{json .Config.Labels}}", name))
    if (labels.get("com.docker.compose.project"), labels.get("com.docker.compose.service")) != ("tutti-rebuild", service):
        raise SystemExit("Container identity check failed")
    return name


def completed_sessions(postgres):
    query = """SELECT count(*), md5(coalesce(string_agg(id::text, ',' ORDER BY id),''))
               FROM tutoring_sessions WHERE status='COMPLETED'"""
    return docker("exec", postgres, "psql", "-XAt", "-U", "tutti", "-d", "tutti_demo", "-c", query)


def until(expected):
    for _ in range(25):
        sleep(1)
        if sample() == expected:
            return
    raise RuntimeError(f"Readiness did not return HTTP {expected} within the probe window")


def drill():
    redis = owned_container("redis")
    postgres = owned_container("postgres")
    if docker("inspect", "-f", "{{.State.Paused}}", redis) != "false" or sample() != 200:
        raise SystemExit("The drill requires a running Redis and a ready rebuild API")
    before = completed_sessions(postgres)
    try:
        docker("pause", redis)
        print(json.dumps({"redis_paused": timestamp()}), flush=True)
        until(503)
    finally:
        docker("unpause", redis)
        print(json.dumps({"redis_resumed": timestamp()}), flush=True)
    until(200)
    if completed_sessions(postgres) != before:
        raise SystemExit("Completed session IDs changed during observation")
    print(json.dumps({"completed_session_ids_verified": int(before.split("|")[0])}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--redis-drill", action="store_true", help="briefly pause only the rebuild Redis and restore it")
    parser.add_argument("--samples", type=int, default=1)
    args = parser.parse_args()
    if args.redis_drill:
        drill()
    else:
        for i in range(args.samples):
            if i:
                sleep(1)
            sample()
