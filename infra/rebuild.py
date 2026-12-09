"""Run the local Tutti demo with simulated university sign-in. Run from the repository root.

    python infra/rebuild.py setup        # databases, Keycloak, Mailpit, migrations, base data, worker
    python infra/rebuild.py large        # optional: the large demo catalog and extra accounts
    python infra/rebuild.py transcripts  # optional: the C3 transcript accounts (after large)
    python infra/rebuild.py api          # the Go API, in its own terminal
    python infra/rebuild.py web          # the React app on http://127.0.0.1:5174, in its own terminal
    python infra/rebuild.py stop         # stop the containers and keep the data
    python infra/rebuild.py reset --confirm tutti-rebuild   # erase the demo data

The Docker quick start (docker compose up) runs the same demo on port 5175. See docs/guides/local-demo.md.
"""
from hashlib import md5
from uuid import UUID
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
from urllib.error import HTTPError

import demo

BASE = Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local/share")) / "TuttiDemo" / "rebuild"
CONFIG = BASE / "environment.json"
PROJECT = "tutti-rebuild"
ORIGIN = "http://127.0.0.1:5174"
ISSUER = "http://127.0.0.1:8181/realms/tutti-demo"
COMPOSE = ["docker", "compose", "-p", PROJECT, "--env-file", os.devnull]
for filename in ("compose.yaml", "compose.sso.yaml", "compose.demo.yaml", "compose.rebuild.yaml"):
    COMPOSE.extend(["-f", filename])
COMPOSE.extend(["--profile", "workers"])


def settings():
    BASE.mkdir(parents=True, mode=0o700, exist_ok=True)
    if os.name == "nt":
        account = subprocess.check_output(["whoami"], text=True).strip()
        subprocess.run(["icacls", str(BASE), "/inheritance:r", "/grant:r", account + ":(OI)(CI)F",
                        "*S-1-5-18:(OI)(CI)F"], check=True, stdout=subprocess.DEVNULL)
    if not CONFIG.exists():
        with os.fdopen(os.open(CONFIG, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as config:
            json.dump({key: secrets.token_hex(24) for key in ("database", "admin", "client", "password")}, config)
    secrets_map = json.loads(CONFIG.read_text())
    database = secrets_map["database"]
    return os.environ | dict(
        POSTGRES_DB="tutti_demo", POSTGRES_USER="tutti", POSTGRES_PASSWORD=database, POSTGRES_PORT="15433",
        DATABASE_URL=f"postgres://tutti:{database}@127.0.0.1:15433/tutti_demo?sslmode=disable",
        WORKER_DATABASE_URL=f"postgres://tutti:{database}@postgres:5432/tutti_demo?sslmode=disable",
        REDIS_PORT="16380", REDIS_URL="redis://127.0.0.1:16380/0", PUBLIC_ORIGIN=ORIGIN,
        HTTP_ADDR="127.0.0.1:18180", APP_ENV="development", REALTIME_NAMESPACE=PROJECT,
        OIDC_ENABLED="true", OIDC_CLIENT_SECRET=secrets_map["client"], OIDC_ISSUER_URL=ISSUER,
        OIDC_REDIRECT_URL=ORIGIN + "/api/v1/auth/oidc/callback", OIDC_CLIENT_ID="tutti-backend",
        DEMO_IDP_PASSWORD=secrets_map["password"], TUTTI_OIDC_CLIENT_SECRET=secrets_map["client"],
        KEYCLOAK_ADMIN_USERNAME="rebuild-admin", KEYCLOAK_ADMIN_PASSWORD=secrets_map["admin"],
        VITE_DEV_PASSWORD_LOGIN="false", DEVELOPMENT_PASSWORD_AUTH="false", VITE_SSO_DEMO="true",
        UNIVERSITY_EMAIL_DOMAINS="example.test", REALTIME_MONITOR_ADDR="127.0.0.1:19091",
        TUTTI_VITE_PORT="5174", TUTTI_VITE_API_TARGET="http://127.0.0.1:18180", MAILPIT_PORT="8026",
        REBUILD_REALM_DIR=(BASE / "realm").as_posix())


def main(action):
    env = settings()
    demo.PROJECT, demo.ISSUER, demo.COMPOSE = PROJECT, ISSUER, COMPOSE
    env["TUTTI_TRANSCRIPT_MODE"] = "synthetic-delete-on-decision"
    if action == "setup":
        directory = Path(env["REBUILD_REALM_DIR"])
        directory.mkdir(exist_ok=True)
        realm = json.loads(next((demo.ROOT / "infra/keycloak/realm").glob("*.json")).read_text(encoding="utf-8"))
        realm["clients"][0].update(redirectUris=[env["OIDC_REDIRECT_URL"]], webOrigins=[ORIGIN])
        (directory / "realm.json").write_text(json.dumps(realm), encoding="utf-8")
        demo.verify_project(env)
        demo.run(COMPOSE + ["up", "-d", "--wait", "postgres", "redis", "keycloak", "mailpit"], env)
        demo.run(["migrate", "-path", "backend/migrations", "-database", env["DATABASE_URL"], "up"], env, capture=True)
        demo.run(["go", "-C", "backend", "run", "./cmd/seed-demo", "--local-demo", "--sso-only"], env)
        demo.bind_demo_accounts(env)
        demo.run(COMPOSE + ["up", "-d", "--build", "--wait", "worker"], env)
        print("Demo ready. Start `python infra/rebuild.py api` and `python infra/rebuild.py web` in two terminals.")
    elif action == "transcripts":
        demo.verify_project(env)
        demo.run(["migrate", "-path", "backend/migrations", "-database", env["DATABASE_URL"], "up"], env, capture=True)
        people = [("match", 101), ("mismatch", 110), ("missing", 119), ("scan", 128), ("upload", 137), ("second", 146),
                  ("check-match", 65), ("check-mismatch", 74), ("check-scan", 83)]
        accounts = []
        for label, n in people:
            local_id = UUID(hex=md5(f"rebuild:person:{n}".encode(), usedforsecurity=False).hexdigest())
            accounts.append((f"tutti-demo-c3-{label}", f"peer{n}@example.test", "Tutti Demo", label.title(), str(local_id)))
        query = "SELECT coalesce(json_object_agg(user_id,subject),'{}') FROM oidc_identities WHERE issuer=:'issuer';"
        rows = demo.run(COMPOSE + ["exec", "-T", "postgres", "psql", "-XAt", "-U", "tutti", "-d", "tutti_demo",
                                   "-v", "ON_ERROR_STOP=1", "-v", "issuer="+ISSUER], env, capture=True, input_data=query)
        demo.bind_demo_accounts(env, accounts, existing=json.loads(rows))
    elif action == "api":
        portable = BASE.parent / "tools/transcripts/Scripts/python.exe"
        if os.name == "nt" and portable.is_file():
            env.setdefault("TUTTI_TRANSCRIPT_PYTHON", str(portable))
        demo.run(["go", "-C", "backend", "run", "./cmd/api"], env)
    elif action == "web":
        public = os.environ | {k: v for k, v in env.items() if k.startswith(("TUTTI_VITE_", "VITE_"))}
        demo.run([shutil.which("npm.cmd" if os.name == "nt" else "npm"), "--prefix", "frontend", "run",
                  "dev", "--", "--host", "127.0.0.1"], public)
    elif action == "large":
        demo.verify_project(env)
        with (demo.ROOT / "infra/demo-large.sql").open("rb") as sql:
            subprocess.run(COMPOSE + ["exec", "-T", "-e", "PGAPPNAME=tutti-rebuild-seed", "postgres", "psql", "-Xq", "-v", "ON_ERROR_STOP=1",
                                      "-U", "tutti", "-d", "tutti_demo"], env=env, stdin=sql, check=True)
        roles = [
            ("arts", "faculty1", "coord", 1), ("science", "faculty2", "coord", 2),
            ("applicant", "peer30", "person", 30), ("discipline", "peer37", "person", 37),
            ("suspended", "peer38", "person", 38),
        ]
        accounts = []
        for label, email, kind, n in roles:
            local_id = UUID(hex=md5(f"rebuild:{kind}:{n}".encode(), usedforsecurity=False).hexdigest())
            accounts.append((f"tutti-demo-{label}", email + "@example.test", "Tutti Demo", label.title(), str(local_id)))
        query = "SELECT coalesce(json_object_agg(user_id,subject),'{}') FROM oidc_identities WHERE issuer=:'issuer';"
        rows = demo.run(COMPOSE + ["exec", "-T", "postgres", "psql", "-XAt", "-U", "tutti", "-d", "tutti_demo",
                                   "-v", "ON_ERROR_STOP=1", "-v", "issuer="+ISSUER],
                        env, capture=True, input_data=query)
        demo.bind_demo_accounts(env, accounts, existing=json.loads(rows))

    elif action == "stop":
        demo.verify_project(env)
        demo.run(COMPOSE + ["down"], env)
    elif action == "reset":
        # Erases the demo database, Keycloak realm and inbox. The generated passwords stay.
        demo.verify_project(env)
        demo.run(COMPOSE + ["down", "--volumes"], env)


USAGE = f"Usage: python infra/rebuild.py setup | large | transcripts | api | web | stop | reset --confirm {PROJECT}"


if __name__ == "__main__":
    arguments = sys.argv[1:]
    if arguments not in ([action] for action in ("setup", "large", "transcripts", "api", "web", "stop")) \
            and arguments != ["reset", "--confirm", PROJECT]:
        sys.exit(USAGE)
    try:
        main(arguments[0])
    except HTTPError as error:
        sys.exit(f"Local provider request failed (HTTP {error.code}).")
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
